from app import db, socketio
from app.models.booking import Booking, BookingAnimal, BookingService, BookingStatusLog
from app.models.customer import Customer
from app.models.animal import AnimalType, Size, CoatType, Animal, Breed
from app.models.service import Service
from app.services.booking_service import BookingService as BookingLogicService
from app.services.availability_service import AvailabilityService
from app.services.webhook_service import WebhookService
from app.services.notification_service import NotificationService, NotificationType
from datetime import datetime
import re
import traceback

class FlowService:
    @staticmethod
    def get_initial_data(flow_token=None):
        """Restituisce i dati per la schermata iniziale (INIT_AUTH) o QUESTION_ONE."""
        
        print(f"🔍 DEBUG INIT: Ricevuto flow_token raw: '{flow_token}' (Type: {type(flow_token)})")
        
        data = {
            "phone_default": "",
            "booking_id": "",
            "booking_summary": "Caricamento dettagli..."
        }

        if flow_token:
            clean_token = str(flow_token).strip()
            
            # Extract booking_id if present (format: "booking_123" or just "123" if simple)
            if "booking_" in clean_token:
                parts = clean_token.split("booking_")
                if len(parts) > 1:
                    booking_id_str = parts[1]
                    data["booking_id"] = booking_id_str
                    print(f"🆔 DEBUG INIT: Booking ID estratto: {booking_id_str}")
                    
                    # Fetch Booking Details
                    try:
                        booking = Booking.query.get(int(booking_id_str))
                        if booking:
                            # Verify if booking matches the phone (security)
                            # If token is phone number, verify it
                            # For now, we trust the token if it's a direct link
                            date_str = booking.datetime.strftime("%d/%m/%Y")
                            time_str = booking.datetime.strftime("%H:%M")
                            
                            # Animal Name
                            animal_names = [ba.animal.name for ba in booking.booking_animals if ba.animal]
                            if not animal_names:
                                for bs in booking.booking_services:
                                    if bs.animal and bs.animal.name not in animal_names:
                                        animal_names.append(bs.animal.name)
                            animal_str = ", ".join(animal_names) if animal_names else "il tuo amico a 4 zampe"

                            # Services
                            services = [bs.service.name for bs in booking.booking_services]
                            service_str = ", ".join(services) if services else "Servizio generico"
                            
                            summary = (
                                f"Data: {date_str}\n"
                                f"Ora: {time_str}\n"
                                f"Pet: {animal_str}\n"
                                f"Servizio: {service_str}"
                            )
                            data["booking_summary"] = summary
                            print(f"✅ Booking Summary: {summary}")
                        else:
                            data["booking_summary"] = "Prenotazione non trovata."
                            print(f"❌ Booking {booking_id_str} not found in DB")
                    except Exception as e:
                        print(f"Error fetching booking details: {e}")
                        data["booking_summary"] = "Errore nel recupero dettagli."

            # Check for phone number
            if re.match(r'^\+?[0-9\s\-]{7,15}$', clean_token):
                data["phone_default"] = clean_token

        # Return data for the screen.
        return {
            "screen": "QUESTION_ONE", 
            "data": data
        }

    @staticmethod
    def handle_ping():
        return {"data": {"status": "active"}}

    @staticmethod
    def process_flow(action, data_payload, flow_token=None, admin_id=1):
        """Gestisce la logica principale del flow in base all'azione."""
        print(f"🔄 Processing Flow Action: {action} | Payload: {data_payload} | AdminID: {admin_id}")
        
        if action == "INIT":
            return FlowService.get_initial_data(flow_token)
        elif action == "ping":
            return FlowService.handle_ping()
        elif action == "complete":
            print("🚀 [FLOW-DEBUG] Action 'complete' received. Starting processing...")
            
            # 1. Extraction
            selection = data_payload.get("selection")
            booking_id_str = data_payload.get("booking_id")
            
            print(f"📥 [FLOW-DEBUG] Extracted Data - Selection: '{selection}', Booking ID: '{booking_id_str}'")
            
            FlowService._perform_booking_update(booking_id_str, selection)

            return {"screen": "SUCCESS", "data": {}}
        elif action == "data_exchange":
            flow_event = data_payload.get("flow_event") or data_payload.get("action")
            print(f"👉 Evento Flow: {flow_event}")
            
            if flow_event == "check_user":
                return FlowService._check_user(data_payload, admin_id)
            elif flow_event == "process_booking_selection":
                return FlowService._process_booking_selection(data_payload)
            elif flow_event == "register_user":
                return FlowService._register_user(data_payload, admin_id)
            elif flow_event == "select_animal":
                return FlowService._select_animal(data_payload, admin_id)
            elif flow_event == "go_to_add_animal":
                return FlowService._get_pet_info_screen(data_payload, admin_id)
            elif flow_event == "save_animal":
                return FlowService._save_animal(data_payload, admin_id)
            elif flow_event == "select_treatment":
                return FlowService._select_treatment(data_payload, admin_id)
            elif flow_event == "check_availability":
                return FlowService._check_availability(data_payload, admin_id)
            elif flow_event == "confirm_booking":
                return FlowService._confirm_booking(data_payload, admin_id)
            else:
                print(f"⚠️ Evento '{flow_event}' non gestito. Ritorno INIT.")
                return FlowService.get_initial_data(flow_token)
        else:
            print(f"⚠️ Azione '{action}' non gestita.")
            return {"screen": "INIT_AUTH", "data": {}}

    @staticmethod
    def _perform_booking_update(booking_id_str, selection):
        """Helper to update booking status based on selection."""
        if not booking_id_str:
            print("❌ [FLOW-ERROR] Missing booking_id in payload.")
            return False, "ID prenotazione mancante."

        try:
            booking_id = int(booking_id_str)
            booking = Booking.query.get(booking_id)
            
            if not booking:
                print(f"❌ [FLOW-ERROR] Booking {booking_id} not found.")
                return False, "Prenotazione non trovata."
            
            print(f"✅ [FLOW-DEBUG] Booking found: ID={booking.id}, Current Status={booking.status}")

            # Determine new status
            new_status = None
            log_reason = f"WhatsApp Flow Selection: {selection}"
            message = "Nessuna modifica effettuata."
            
            if selection and "Confermo" in selection:
                new_status = 'confirmed'
                message = "La tua prenotazione è stata confermata con successo! 🎉"
            elif selection and "Disdico" in selection:
                new_status = 'cancelled'
                message = "La tua prenotazione è stata disdetta con successo."
            else:
                print(f"⚠️ [FLOW-WARNING] Unknown selection '{selection}'. No status change.")
                return False, "Selezione non valida."
            
            if new_status:
                try:
                    updated = BookingLogicService.update_status(
                        booking=booking,
                        new_status=new_status,
                        reason=log_reason,
                        notify_whatsapp=False # We send a text response in the flow
                    )
                    
                    if updated:
                        db.session.commit()
                        print(f"💾 [FLOW-SUCCESS] Database updated successfully. New Status: {new_status}")
                    else:
                        print(f"ℹ️ [FLOW-INFO] Status already matches ({new_status}). No update needed.")
                        message = f"La prenotazione è già {new_status}."
                        
                except Exception as db_err:
                    db.session.rollback()
                    print(f"🔥 [FLOW-CRITICAL] Database commit failed: {db_err}")
                    traceback.print_exc()
                    return False, "Errore durante il salvataggio."
            
            return True, message
            
        except ValueError:
            print(f"❌ [FLOW-ERROR] Invalid booking_id format: {booking_id_str}")
            return False, "Formato ID non valido."
        except Exception as e:
            print(f"🔥 [FLOW-CRITICAL] Unexpected error processing booking update: {e}")
            traceback.print_exc()
            return False, "Errore imprevisto del server."

    @staticmethod
    def _process_booking_selection(payload):
        selection = payload.get("selection")
        booking_id = payload.get("booking_id")
        
        success, message = FlowService._perform_booking_update(booking_id, selection)
        
        return {
            "screen": "BOOKING_RESULT",
            "data": {
                "message": message
            }
        }

    @staticmethod
    def _check_user(payload, admin_id):
        phone = payload.get("phone")
        if not phone:
            return {"screen": "INIT_AUTH", "data": {"error": "Telefono mancante"}}
            
        # Normalizzazione telefono (semplice)
        phone = phone.strip()
        
        customer = Customer.query.filter_by(phone=phone, admin_id=admin_id).first()
        if customer:
            # Utente trovato, mostriamo lista animali
            animals_data = []
            for animal in customer.animals:
                if not animal.is_deleted and animal.is_active:
                    desc = f"{animal.animal_type.name if animal.animal_type else ''}"
                    if animal.breed:
                        desc += f" - {animal.breed.name}"
                    animals_data.append({
                        "id": str(animal.id),
                        "title": animal.name,
                        "description": desc
                    })
            
            return {
                "screen": "ANIMAL_LIST",
                "data": {
                    "animals": animals_data,
                    "customer_name": customer.name
                }
            }
        else:
            # Utente non trovato, registrazione
            return {
                "screen": "USER_REGISTRATION",
                "data": {
                    "phone": phone
                }
            }

    @staticmethod
    def _register_user(payload, admin_id):
        phone = payload.get("phone")
        first_name = payload.get("first_name")
        last_name = payload.get("last_name")
        
        full_name = f"{first_name} {last_name}".strip()
        
        # Check if exists (double check)
        customer = Customer.query.filter_by(phone=phone, admin_id=admin_id).first()
        if not customer:
            customer = Customer(
                admin_id=admin_id,
                name=full_name,
                phone=phone,
                whatsapp_id=phone, # Assumiamo sia lo stesso
                status='Active',
                notes="Registrato via WhatsApp Flow"
            )
            db.session.add(customer)
            db.session.commit()
            print(f"✅ Nuovo cliente registrato: {full_name} ({phone})")
        
        # ...
        # ...
        return FlowService._get_pet_info_screen({"phone": phone}, admin_id)

    @staticmethod
    def _get_pet_info_screen(payload, admin_id):
        # Carica liste per dropdown
        species_list = [{"id": str(s.id), "title": s.name} for s in AnimalType.query.filter_by(admin_id=admin_id).all()]
        size_list = [{"id": str(s.id), "title": s.name} for s in Size.query.filter_by(admin_id=admin_id).all()]
        hair_list = [{"id": str(s.id), "title": s.name} for s in CoatType.query.filter_by(admin_id=admin_id).all()]
        
        # Propaghiamo phone se presente
        return {
            "screen": "PET_INFO",
            "data": {
                "species_list": species_list,
                "size_list": size_list,
                "hair_list": hair_list,
                "phone": payload.get("phone") # Sperando che persista
            }
        }

    @staticmethod
    def _select_animal(payload, admin_id):
        create_new = payload.get("create_new")
        if create_new:
            # L'utente vuole creare un nuovo animale
            return FlowService._get_pet_info_screen(payload, admin_id)
            
        animal_id = payload.get("animal_id")
        if not animal_id:
            return {"screen": "ANIMAL_LIST", "data": {"error": "Seleziona un animale"}}
            
        return FlowService._get_treatment_selection(animal_id, admin_id)

    @staticmethod
    def _save_animal(payload, admin_id):
        # ...
        # ...
        name = payload.get("name")
        species_id = payload.get("species")
        breed = payload.get("breed")
        age = payload.get("age")
        weight = payload.get("weight")
        size_id = payload.get("size")
        hair_id = payload.get("hair")
        
        phone = payload.get("phone")
        customer = None
        if phone:
            customer = Customer.query.filter_by(phone=phone, admin_id=admin_id).first()
        
        # ...
        
        # Gestione Breed (Semplificata: ignoriamo o mettiamo in notes per ora se non match)
        breed_id = None
        notes = f"Età: {age}, Peso: {weight}"
        if breed:
            notes += f", Razza indicata: {breed}"
            
        try:
            # Check IDs validity for this admin
            # (Assuming IDs from form are valid as they came from _get_pet_info_screen filtered list)
            
            new_animal = Animal(
                customer_id=customer.id if customer else None, 
                animal_type_id=int(species_id) if species_id else 1,
                size_id=int(size_id) if size_id else 1,
                coat_type_id=int(hair_id) if hair_id else 1,
                name=name,
                notes=notes,
                is_active=True
            )
            if not new_animal.customer_id:
                  print("❌ ERRORE: Manca customer/phone in save_animal")
                  raise ValueError("Customer not found")
                  
            db.session.add(new_animal)
            db.session.commit()
            return FlowService._get_treatment_selection(new_animal.id, admin_id)
        except Exception as e:
            print(f"Errore save_animal: {e}")
            db.session.rollback()
            return {"screen": "PET_INFO", "data": {"error": "Errore salvataggio"}}

    @staticmethod
    def _get_treatment_selection(animal_id, admin_id):
        # Carica servizi
        services = Service.query.filter_by(is_active=True, admin_id=admin_id).all()
        treatments_data = []
        for s in services:
            treatments_data.append({
                "id": str(s.id),
                "title": s.name,
                "description": f"{s.base_duration_minutes} min - {s.base_price}€"
            })
            
        return {
            "screen": "TREATMENT_SELECTION",
            "data": {
                "treatments": treatments_data,
                "animal_id": str(animal_id) # Passiamo l'animale selezionato
            }
        }

    @staticmethod
    def _select_treatment(payload, admin_id):
        treatment_id = payload.get("treatment_id")
        animal_id = payload.get("animal_id")
        
        today_str = datetime.now().strftime("%Y-%m-%d")
        
        # Calcolo durata preliminare
        service = Service.query.filter_by(id=treatment_id, admin_id=admin_id).first()
        duration_text = f"⏱️ Durata: {service.base_duration_minutes} min" if service else ""
        
        return {
            "screen": "DATE_SELECTION",
            "data": {
                "today_date": today_str,
                "duration_text": duration_text,
                "treatment_id": treatment_id,
                "animal_id": animal_id
            }
        }

    @staticmethod
    def _check_availability(payload, admin_id):
        date_str = payload.get("date")
        if not date_str:
            date_str = datetime.now().strftime("%Y-%m-%d")
            
        treatment_id = payload.get("treatment_id")
        animal_id = payload.get("animal_id")
        
        # Calcolo durata precisa
        duration = 30
        if treatment_id:
            srv = Service.query.filter_by(id=treatment_id, admin_id=admin_id).first()
            if srv: duration = srv.base_duration_minutes
            
        # TODO: Aggiungere logica moltiplicatori taglia/pelo se avessimo animal_id
        
        available_slots = AvailabilityService.get_available_slots(admin_id, date_str, duration)
        
        error_msg = " " if available_slots else "❌ Nessuna disponibilità."
        
        return {
            "screen": "TIME_SELECTION",
            "data": {
                "selected_date": date_str,
                "selected_date_text": f"Disponibilità {date_str}",
                "times": available_slots,
                "error_message": error_msg,
                "treatment_id": treatment_id,
                "animal_id": animal_id
            }
        }

    @staticmethod
    def _confirm_booking(payload, admin_id):
        date_str = payload.get("date")
        time_str = payload.get("time")
        treatment_id = payload.get("treatment_id")
        animal_id = payload.get("animal_id")
        
        # Recupero dettagli per il riepilogo
        animal = None
        service = None
        
        try:
            if animal_id:
                animal = Animal.query.join(Customer).filter(Animal.id==int(animal_id), Customer.admin_id==admin_id).first()
            if treatment_id:
                service = Service.query.filter_by(id=int(treatment_id), admin_id=admin_id).first()
        except (ValueError, TypeError):
            print(f"❌ Errore conversione ID: animal={animal_id}, service={treatment_id}")

        if not animal or not service:
            print(f"❌ Dati mancanti o non autorizzati: animal={animal}, service={service}")
            return {
                "screen": "SUMMARY", 
                "data": {
                    "when_text": "Errore", 
                    "details_text": "Si è verificato un errore nei dati della prenotazione. Riprova."
                }
            }

        if not date_str:
             print("❌ Errore: Data mancante nel payload")
             return {
                "screen": "SUMMARY", 
                "data": {
                    "when_text": "Errore", 
                    "details_text": "Data della prenotazione mancante. Assicurati di aver selezionato un giorno."
                }
            }

        try:
            # 1. Trova Customer da Animale
            customer = animal.owner
            
            # 2. Crea Booking
            booking_dt = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M")
            new_booking = Booking(
                admin_id=admin_id,
                customer_id=customer.id,
                datetime=booking_dt,
                status='confirmed',
                total_price=service.base_price, # Prezzo base per ora
                notes="Prenotazione via WhatsApp Flow V2"
            )
            db.session.add(new_booking)
            db.session.flush()

            # 3. BookingAnimal
            ba = BookingAnimal(
                booking_id=new_booking.id,
                animal_id=animal.id,
                duration_minutes=service.base_duration_minutes,
                price=service.base_price
            )
            db.session.add(ba)

            # 4. BookingService
            bs = BookingService(
                booking_id=new_booking.id,
                service_id=service.id,
                animal_id=animal.id,
                duration_minutes=service.base_duration_minutes,
                price=service.base_price
            )
            db.session.add(bs)

            db.session.commit()
            print(f"💾 Prenotazione salvata nel DB con ID: {new_booking.id}")
            
            # Genera promemoria futuri
            try:
                from app.services.whatsapp_service import WhatsAppService
                WhatsAppService.schedule_future_reminders(new_booking)
            except Exception as e:
                print(f"⚠️ Errore scheduling promemoria: {e}")
            
            # Notifica WebSocket
            try:
                NotificationService.create_notification(
                    type=NotificationType.NEW_BOOKING,
                    title="Nuova Prenotazione WhatsApp",
                    message=f"Nuova prenotazione da {customer.name} per {animal.name}",
                    booking_id=new_booking.id,
                    recipient_id=new_booking.admin_id, # Scoped
                    link=f"/bookings/{new_booking.id}",
                    metadata={"source": "whatsapp_flow"}
                )
            except Exception as e:
                print(f"⚠️ Errore invio notifica WebSocket: {e}")
                
        except Exception as e:
            print(f"❌ Errore salvataggio DB: {e}")
            db.session.rollback()
            return {
                "screen": "SUMMARY", 
                "data": {
                    "when_text": "Errore di Sistema", 
                    "details_text": "Impossibile salvare la prenotazione. Riprova più tardi."
                }
            }

        when_text = f"{date_str} alle ore {time_str}"
        details_text = f"{animal.name} ({animal.animal_type.name}) - {service.name}"

        return {
            "screen": "SUMMARY",
            "data": {
                "when_text": when_text,
                "details_text": details_text
            }
        }
