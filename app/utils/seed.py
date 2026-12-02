from app import db
from app.models.admin import Admin
from app.models.animal import Animal, AnimalType, Breed, CoatType, Size
from app.models.auto_messages import (
    AutoMessage,
    AutoMessageSend,
    AutoMessageSettings,
    AutomationRule,
)
from app.models.booking import Booking, BookingAnimal, BookingService, BookingStatusLog
from app.models.communication_log import CommunicationLog
from app.models.customer import Customer
from app.models.global_settings import GlobalSettings
from app.models.notification import Notification, NotificationType
from app.models.schedule import Availability, TimeSlot, WorkingDay
from app.models.service import Service
from app.models.store_settings import StoreSettings
from app.models.time_matrix import TimeMatrix
from datetime import date, datetime, time, timedelta
import json


def seed_references():
    """Popola il database con dati dimostrativi completi per tutte le feature."""

    # 0. Global Settings (System Admin)
    if not GlobalSettings.query.first():
        db.session.add(
            GlobalSettings(
                whatsapp_phone_number_id="DEMO_PHONE_ID",
                whatsapp_business_account_id="DEMO_WABA_ID",
                whatsapp_access_token="DEMO_ACCESS_TOKEN",
                telegram_bot_token="DEMO_TELEGRAM_TOKEN",
                telegram_bot_username="ZampeFeliciDemoBot",
                sms_api_key="DEMO_SMS_KEY",
            )
        )
        db.session.commit()

    # 1. Utenti Admin / Groomer / System Admin
    if not Admin.query.filter_by(username="admin").first():
        admin = Admin(
            username="admin",
            email="admin@groomme.demo",
            role="groomer",
        )
        admin.set_password("demo1234")
        db.session.add(admin)

    if not Admin.query.filter_by(username="superadmin").first():
        superadmin = Admin(
            username="superadmin",
            email="superadmin@groomme.demo",
            role="system_admin",
        )
        superadmin.set_password("demo1234")
        db.session.add(superadmin)

    if not Admin.query.filter_by(username="zampefelici").first():
        groomer2 = Admin(
            username="zampefelici",
            email="staff@zampefelici.demo",
            role="groomer",
        )
        groomer2.set_password("demo1234")
        db.session.add(groomer2)

    db.session.commit()

    admins = Admin.query.all()

    for admin in admins:
        # Store Settings
        if not StoreSettings.query.filter_by(admin_id=admin.id).first():
            db.session.add(
                StoreSettings(
                    admin_id=admin.id,
                    store_name="Zampe Felici Toelettatura"
                    if admin.username == "admin"
                    else f"Salone {admin.username.title()}",
                    store_description=(
                        "Salone di toelettatura professionale per cani, gatti e piccoli animali. "
                        "Bagni terapeutici, tagli a forbice, stripping e trattamenti spa."
                    ),
                    store_address="Via Roma 42, 20121 Milano",
                    store_phone="+39 02 1234567",
                    store_email="info@zampefelici.demo",
                    is_whatsapp_enabled=True,
                    is_telegram_enabled=True,
                    is_sms_enabled=True,
                )
            )

        # Tipi Animali, Razze, Taglie, Pelo, Servizi (solo per admin principale per compatibilità constraint SQLite)
        if admin.username == "admin":
            animal_types_data = [
                {"name": "Cane", "icon": "dog"},
                {"name": "Gatto", "icon": "cat"},
                {"name": "Coniglio", "icon": "rabbit"},
            ]
            for item in animal_types_data:
                if not AnimalType.query.filter_by(admin_id=admin.id, name=item["name"]).first():
                    db.session.add(
                        AnimalType(admin_id=admin.id, name=item["name"], icon=item["icon"])
                    )
            db.session.commit()

            dog_type = AnimalType.query.filter_by(admin_id=admin.id, name="Cane").first()
            cat_type = AnimalType.query.filter_by(admin_id=admin.id, name="Gatto").first()

            breeds_data = [
                ("Golden Retriever", dog_type),
                ("Barboncino", dog_type),
                ("Bulldog Francese", dog_type),
                ("Pastore Tedesco", dog_type),
                ("Bassotto", dog_type),
                ("Persiano", cat_type),
                ("Maine Coon", cat_type),
                ("Europeo", cat_type),
            ]
            for breed_name, atype in breeds_data:
                if atype and not Breed.query.filter_by(admin_id=admin.id, name=breed_name).first():
                    db.session.add(
                        Breed(admin_id=admin.id, animal_type_id=atype.id, name=breed_name)
                    )

            sizes_data = [
                {"name": "Piccola", "modifier": 1.0, "min": 0, "max": 10},
                {"name": "Media", "modifier": 1.2, "min": 10, "max": 25},
                {"name": "Grande", "modifier": 1.5, "min": 25, "max": 45},
                {"name": "Extra Large", "modifier": 2.0, "min": 45, "max": 100},
            ]
            for item in sizes_data:
                if not Size.query.filter_by(admin_id=admin.id, name=item["name"]).first():
                    db.session.add(
                        Size(
                            admin_id=admin.id,
                            name=item["name"],
                            price_multiplier=item["modifier"],
                            min_weight_kg=item["min"],
                            max_weight_kg=item["max"],
                        )
                    )

            coat_data = [
                {"name": "Corto", "modifier": 1.0},
                {"name": "Medio", "modifier": 1.2},
                {"name": "Lungo", "modifier": 1.5},
                {"name": "Riccio", "modifier": 1.4},
                {"name": "Doppio", "modifier": 1.6},
            ]
            for item in coat_data:
                if not CoatType.query.filter_by(admin_id=admin.id, name=item["name"]).first():
                    db.session.add(
                        CoatType(
                            admin_id=admin.id,
                            name=item["name"],
                            time_multiplier=item["modifier"],
                        )
                    )

            services_data = [
                {
                    "name": "Lavaggio Base",
                    "duration": 30,
                    "price": 25.0,
                    "color": "#3B82F6",
                    "desc": "Bagno con shampoo delicato, asciugatura e spazzolatura.",
                },
                {
                    "name": "Tosatura Completa",
                    "duration": 60,
                    "price": 45.0,
                    "color": "#10B981",
                    "desc": "Bagno completo, taglio a macchinetta o forbice e rifinitura.",
                },
                {
                    "name": "Taglio Unghie",
                    "duration": 15,
                    "price": 10.0,
                    "color": "#F59E0B",
                    "desc": "Spuntatura sicura delle unghie e controllo polpastrelli.",
                },
                {
                    "name": "Stripping",
                    "duration": 90,
                    "price": 65.0,
                    "color": "#8B5CF6",
                    "desc": "Tecnica manuale per pelo ruvido per mantenere struttura e colore.",
                },
                {
                    "name": "Bagno Antiparassitario",
                    "duration": 45,
                    "price": 35.0,
                    "color": "#EF4444",
                    "desc": "Trattamento igienizzante e lenitivo specifico per la cute.",
                },
                {
                    "name": "Trattamento Spa & Maschera",
                    "duration": 60,
                    "price": 55.0,
                    "color": "#EC4899",
                    "desc": "Idratazione profonda all'olio di argan, massaggio e profumazione.",
                },
            ]
            for item in services_data:
                if not Service.query.filter_by(admin_id=admin.id, name=item["name"]).first():
                    db.session.add(
                        Service(
                            admin_id=admin.id,
                            name=item["name"],
                            base_duration_minutes=item["duration"],
                            base_price=item["price"],
                            color=item["color"],
                            description=item["desc"],
                        )
                    )
            db.session.commit()

            # Orari Negozio (Lun-Ven spezzato, Sab mattina, Dom chiuso)
            for day in range(7):
                if not WorkingDay.query.filter_by(admin_id=admin.id, day_of_week=day).first():
                    is_open = day != 6
                    wd = WorkingDay(admin_id=admin.id, day_of_week=day, is_working=is_open)
                    db.session.add(wd)
                    db.session.flush()
                    if day < 5:
                        db.session.add(TimeSlot(working_day_id=wd.id, start_time=time(9, 0), end_time=time(13, 0)))
                        db.session.add(TimeSlot(working_day_id=wd.id, start_time=time(14, 30), end_time=time(18, 30)))
                    elif day == 5:
                        db.session.add(TimeSlot(working_day_id=wd.id, start_time=time(9, 0), end_time=time(13, 30)))
            db.session.commit()

        # Regole di Automazione
        default_rules = [
            {"trigger": "booking_created", "template": "booking_created_flow", "config": None},
            {"trigger": "booking_updated", "template": "booking_updated_flow", "config": None},
            {"trigger": "booking_cancelled", "template": "booking_cancelled", "config": None},
            {
                "trigger": "booking_reminder",
                "template": "booking_reminder_flow",
                "config": json.dumps({"offset_minutes": 1440}),
            },
        ]
        for rule_data in default_rules:
            existing = AutomationRule.query.filter_by(
                admin_id=admin.id, trigger_type=rule_data["trigger"]
            ).first()
            if not existing:
                db.session.add(
                    AutomationRule(
                        admin_id=admin.id,
                        trigger_type=rule_data["trigger"],
                        template_name=rule_data["template"],
                        trigger_config=rule_data["config"],
                        is_active=True,
                    )
                )

        if not AutoMessageSettings.query.filter_by(admin_id=admin.id).first():
            db.session.add(
                AutoMessageSettings(
                    admin_id=admin.id,
                    service_enabled=True,
                    quota_total=100,
                )
            )

        db.session.commit()

    # 2. Dati ricchi per l'admin principale ('admin')
    main_admin = Admin.query.filter_by(username="admin").first()
    if not main_admin:
        return

    dog_type = AnimalType.query.filter_by(admin_id=main_admin.id, name="Cane").first()
    cat_type = AnimalType.query.filter_by(admin_id=main_admin.id, name="Gatto").first()
    sizes = {s.name: s for s in Size.query.filter_by(admin_id=main_admin.id).all()}
    coats = {c.name: c for c in CoatType.query.filter_by(admin_id=main_admin.id).all()}
    breeds = {b.name: b for b in Breed.query.filter_by(admin_id=main_admin.id).all()}
    services = {s.name: s for s in Service.query.filter_by(admin_id=main_admin.id).all()}

    # TimeMatrix (Matrice Tempi)
    if not TimeMatrix.query.filter_by(admin_id=main_admin.id).first() and dog_type:
        for sz_name, sz in sizes.items():
            for ct_name, ct in coats.items():
                for svc_name, svc in services.items():
                    duration = int(round(svc.base_duration_minutes * float(sz.price_multiplier) * float(ct.time_multiplier) / 5.0) * 5)
                    db.session.add(
                        TimeMatrix(
                            admin_id=main_admin.id,
                            animal_type_id=dog_type.id,
                            size_id=sz.id,
                            coat_type_id=ct.id,
                            service_id=svc.id,
                            duration_minutes=max(15, duration),
                        )
                    )
        db.session.commit()

    # Availability Overrides (Eccezioni Calendario)
    today = date.today()
    if not Availability.query.filter_by(admin_id=main_admin.id).first():
        closure = Availability(
            admin_id=main_admin.id,
            specific_date=today + timedelta(days=10),
            is_available=False,
            notes="Chiusura per corso di aggiornamento professionale",
        )
        special_open = Availability(
            admin_id=main_admin.id,
            specific_date=today + timedelta(days=6),
            is_available=True,
            notes="Apertura straordinaria su appuntamento",
        )
        db.session.add_all([closure, special_open])
        db.session.flush()
        db.session.add(TimeSlot(availability_id=special_open.id, start_time=time(9, 30), end_time=time(13, 0)))
        db.session.commit()

    # Clienti & Animali
    if not Customer.query.filter_by(admin_id=main_admin.id).first():
        customers_data = [
            {
                "name": "Giulia Bianchi",
                "phone": "393330000001",
                "email": "giulia.bianchi@example.com",
                "status": "VIP",
                "notes": "Preferisce appuntamenti al mattino.",
                "pets": [
                    {"name": "Luna", "type": dog_type, "breed": "Golden Retriever", "size": "Grande", "coat": "Lungo", "weight": 29.5, "age": 4},
                    {"name": "Milo", "type": cat_type, "breed": "Europeo", "size": "Piccola", "coat": "Corto", "weight": 4.2, "age": 3},
                ],
            },
            {
                "name": "Luca Verdi",
                "phone": "393330000002",
                "email": "luca.verdi@example.com",
                "status": "Regular",
                "notes": "Barboncino molto tranquillo.",
                "pets": [
                    {"name": "Leo", "type": dog_type, "breed": "Barboncino", "size": "Piccola", "coat": "Riccio", "weight": 6.8, "age": 5},
                ],
            },
            {
                "name": "Chiara Moretti",
                "phone": "393330000003",
                "email": "chiara.moretti@example.com",
                "status": "VIP",
                "notes": "Richiede sempre maschera idratante.",
                "pets": [
                    {"name": "Stella", "type": cat_type, "breed": "Persiano", "size": "Piccola", "coat": "Lungo", "weight": 4.5, "age": 6},
                    {"name": "Oliver", "type": cat_type, "breed": "Maine Coon", "size": "Media", "coat": "Doppio", "weight": 8.2, "age": 2},
                ],
            },
            {
                "name": "Marco Conti",
                "phone": "393330000004",
                "email": "marco.conti@example.com",
                "status": "Active",
                "notes": "",
                "pets": [
                    {"name": "Rocky", "type": dog_type, "breed": "Bulldog Francese", "size": "Media", "coat": "Corto", "weight": 12.4, "age": 3},
                ],
            },
            {
                "name": "Elena Ricci",
                "phone": "393330000005",
                "email": "elena.ricci@example.com",
                "status": "Regular",
                "notes": "Sensibile al phon forte, usare temperatura bassa.",
                "pets": [
                    {"name": "Maya", "type": dog_type, "breed": "Pastore Tedesco", "size": "Extra Large", "coat": "Doppio", "weight": 36.0, "age": 4},
                ],
            },
            {
                "name": "Andrea Esposito",
                "phone": "393330000006",
                "email": "andrea.esposito@example.com",
                "status": "New",
                "notes": "Prima visita nel salone.",
                "pets": [
                    {"name": "Toby", "type": dog_type, "breed": "Bassotto", "size": "Piccola", "coat": "Corto", "weight": 7.1, "age": 1},
                ],
            },
            {
                "name": "Sara Colombo",
                "phone": "393330000007",
                "email": "sara.colombo@example.com",
                "status": "VIP",
                "notes": "Abbonamento mensile lavaggio.",
                "pets": [
                    {"name": "Coco", "type": dog_type, "breed": "Barboncino", "size": "Piccola", "coat": "Riccio", "weight": 5.4, "age": 7},
                    {"name": "Briciola", "type": dog_type, "breed": "Bassotto", "size": "Piccola", "coat": "Medio", "weight": 6.5, "age": 4},
                ],
            },
            {
                "name": "Davide Romano",
                "phone": "393330000008",
                "email": "davide.romano@example.com",
                "status": "Active",
                "notes": "Conferma via Telegram.",
                "pets": [
                    {"name": "Thor", "type": dog_type, "breed": "Golden Retriever", "size": "Grande", "coat": "Lungo", "weight": 32.0, "age": 5},
                ],
            },
        ]

        created_animals = []
        for c_data in customers_data:
            customer = Customer(
                admin_id=main_admin.id,
                name=c_data["name"],
                phone=c_data["phone"],
                email=c_data["email"],
                status=c_data["status"],
                notes=c_data["notes"],
                whatsapp_id=c_data["phone"],
            )
            db.session.add(customer)
            db.session.flush()
            for pet in c_data["pets"]:
                animal = Animal(
                    customer_id=customer.id,
                    animal_type_id=pet["type"].id,
                    breed_id=breeds[pet["breed"]].id if pet["breed"] in breeds else None,
                    size_id=sizes[pet["size"]].id,
                    coat_type_id=coats[pet["coat"]].id,
                    name=pet["name"],
                    is_active=True,
                )
                db.session.add(animal)
                db.session.flush()
                created_animals.append((customer, animal))
        db.session.commit()

        # Prenotazioni nella settimana corrente e nel mese
        if created_animals and not Booking.query.filter_by(admin_id=main_admin.id).first():
            schedule_plan = [
                (-3, 9, 30, "completed", "Lavaggio Base", 0, "Pelo lucido e senza nodi."),
                (-2, 11, 0, "completed", "Tosatura Completa", 2, "Taglio estivo regolare."),
                (-1, 15, 0, "completed", "Stripping", 4, "Ottimo risultato."),
                (-1, 16, 30, "no_show", "Taglio Unghie", 5, "Cliente non presentato."),
                (0, 9, 0, "completed", "Tosatura Completa", 1, "Mattina completata."),
                (0, 10, 30, "confirmed", "Trattamento Spa & Maschera", 3, "Confermato via WhatsApp."),
                (0, 14, 30, "confirmed", "Lavaggio Base", 6, "Richiede shampoo ipoallergenico."),
                (0, 16, 0, "pending", "Bagno Antiparassitario", 7, "In attesa di conferma."),
                (1, 9, 30, "confirmed", "Tosatura Completa", 8, "Cliente VIP."),
                (1, 11, 30, "confirmed", "Lavaggio Base", 9, "Solo asciugatura leggera."),
                (1, 15, 0, "pending", "Stripping", 10, "Promemoria 24h in coda."),
                (2, 10, 0, "confirmed", "Trattamento Spa & Maschera", 0, ""),
                (2, 15, 30, "cancelled", "Lavaggio Base", 2, "Annullato dal cliente per imprevisto."),
                (3, 9, 30, "confirmed", "Tosatura Completa", 3, ""),
                (3, 14, 30, "pending", "Taglio Unghie", 5, ""),
                (4, 10, 30, "confirmed", "Bagno Antiparassitario", 6, ""),
                (5, 9, 30, "confirmed", "Tosatura Completa", 8, "Appuntamento del sabato."),
            ]

            created_bookings = []
            for day_offset, hr, mn, status, svc_name, animal_idx, notes in schedule_plan:
                cust, anim = created_animals[animal_idx % len(created_animals)]
                svc = services.get(svc_name) or list(services.values())[0]
                dt_val = datetime.combine(today + timedelta(days=day_offset), time(hr, mn))
                price = float(svc.base_price) * float(sizes["Media"].price_multiplier if not anim.size else anim.size.price_multiplier)
                price = round(price, 2)

                booking = Booking(
                    customer_id=cust.id,
                    admin_id=main_admin.id,
                    datetime=dt_val,
                    status=status,
                    notes=notes,
                    total_price=price,
                )
                db.session.add(booking)
                db.session.flush()

                db.session.add(
                    BookingAnimal(
                        booking_id=booking.id,
                        animal_id=anim.id,
                        duration_minutes=svc.base_duration_minutes,
                        price=price,
                    )
                )
                db.session.add(
                    BookingService(
                        booking_id=booking.id,
                        service_id=svc.id,
                        animal_id=anim.id,
                        duration_minutes=svc.base_duration_minutes,
                        price=price,
                    )
                )
                db.session.add(
                    BookingStatusLog(
                        booking_id=booking.id,
                        old_status="pending" if status != "pending" else None,
                        new_status=status,
                        user_id=main_admin.id,
                        reason="Demo seed status",
                    )
                )
                created_bookings.append((booking, cust, anim))
            db.session.commit()

            # Notifiche
            if not Notification.query.filter_by(recipient_id=main_admin.id).first():
                notifs = [
                    (NotificationType.NEW_BOOKING, "Nuova prenotazione ricevuta", f"{created_bookings[7][1].name} ha richiesto un appuntamento per {created_bookings[7][2].name}.", False, created_bookings[7][0].id),
                    (NotificationType.CONFIRMATION, "Prenotazione confermata", f"{created_bookings[5][1].name} ha confermato via WhatsApp.", False, created_bookings[5][0].id),
                    (NotificationType.CANCELLATION, "Prenotazione annullata", f"{created_bookings[12][1].name} ha annullato l'appuntamento.", False, created_bookings[12][0].id),
                    (NotificationType.REMINDER, "Promemoria inviati", "Inviati 3 promemoria automatici per gli appuntamenti di domani.", True, None),
                    (NotificationType.SPECIAL_REQUEST, "Nota speciale cliente", "Elena Ricci ha segnalato sensibilità al phon per Maya.", True, created_bookings[1][0].id),
                ]
                for n_type, title, msg, is_read, b_id in notifs:
                    db.session.add(
                        Notification(
                            recipient_id=main_admin.id,
                            booking_id=b_id,
                            type=n_type,
                            title=title,
                            message=msg,
                            is_read=is_read,
                            link="/appointments",
                        )
                    )

            # Template AutoMessage & Storico Invii
            if not AutoMessage.query.filter_by(admin_id=main_admin.id).first():
                tpl1 = AutoMessage(
                    admin_id=main_admin.id,
                    title="Promemoria Appuntamento 24h",
                    content="Ciao {nome_cliente}, ti ricordiamo l'appuntamento di domani alle {ora_appuntamento} per {nome_animale}!",
                    offset_minutes=1440,
                    message_type="reminder",
                    is_active=True,
                )
                tpl2 = AutoMessage(
                    admin_id=main_admin.id,
                    title="Auguri e Promo Mensile",
                    content="Gentile {nome_cliente}, questo mese 15% di sconto sul Trattamento Spa per {nome_animale}!",
                    message_type="scheduled",
                    frequency="monthly",
                    scheduled_time="10:00",
                    recipients_type="all",
                    is_active=True,
                )
                db.session.add_all([tpl1, tpl2])
                db.session.flush()

                for idx, (status, channel) in enumerate(
                    [("sent", "whatsapp"), ("sent", "email"), ("pending", "whatsapp"), ("sent", "telegram"), ("failed", "sms")]
                ):
                    b_obj, c_obj, _ = created_bookings[min(idx + 4, len(created_bookings) - 1)]
                    db.session.add(
                        AutoMessageSend(
                            admin_id=main_admin.id,
                            booking_id=b_obj.id,
                            template_id=tpl1.id if idx % 2 == 0 else tpl2.id,
                            content_snapshot=tpl1.content if idx % 2 == 0 else tpl2.content,
                            channel=channel,
                            message_type="booking_reminder" if idx % 2 == 0 else "booking_created",
                            status=status,
                            scheduled_at=datetime.utcnow() + timedelta(days=2) if status == "pending" else b_obj.datetime - timedelta(hours=24),
                            sent_at=datetime.utcnow() - timedelta(hours=2) if status == "sent" else None,
                            failure_reason="Provider SMS di test non configurato" if status == "failed" else None,
                        )
                    )
                    db.session.add(
                        CommunicationLog(
                            customer_id=c_obj.id,
                            booking_id=b_obj.id,
                            direction="outbound",
                            message_type="reminder" if idx % 2 == 0 else "confirmation",
                            status="sent" if status == "sent" else "failed",
                            message_body=f"Messaggio dimostrativo ({channel}) per {c_obj.name}",
                            external_id=f"demo_msg_{idx+1}",
                        )
                    )
            db.session.commit()

    print("✅ Seed dati dimostrativi completato con successo.")
