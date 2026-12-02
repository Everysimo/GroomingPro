import requests
import json
from flask import current_app
from app import db, socketio
from app.models.booking import Booking, BookingStatusLog
from app.models.communication_log import CommunicationLog
from app.models.auto_messages import AutoMessageSend, AutoMessageSettings, AutomationRule
from datetime import datetime, timedelta

from app.services.message_template_engine import MessageTemplateEngine
from app.services.webhook_service import WebhookService

from dotenv import load_dotenv
import os

class WhatsAppService:
    @staticmethod
    def get_headers(admin_id=None):
        token = None
        # Retrieve from GlobalSettings
        try:
            from app.models.global_settings import GlobalSettings
            settings = GlobalSettings.query.first()
            if settings and settings.whatsapp_access_token:
                token = settings.whatsapp_access_token
        except Exception as e:
            current_app.logger.error(f"Error fetching WhatsApp settings from GlobalSettings: {e}")

        if not token:
            token = current_app.config.get('WHATSAPP_ACCESS_TOKEN')
            if not token:
                # Fallback to env
                load_dotenv()
                token = os.environ.get('WHATSAPP_ACCESS_TOKEN')
        
        return {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json"
        }

    @staticmethod
    def get_base_url(admin_id=None):
        phone_id = None
        # Retrieve from GlobalSettings
        try:
            from app.models.global_settings import GlobalSettings
            settings = GlobalSettings.query.first()
            if settings and settings.whatsapp_phone_number_id:
                phone_id = settings.whatsapp_phone_number_id
        except Exception as e:
            current_app.logger.error(f"Error fetching WhatsApp settings from GlobalSettings: {e}")

        if not phone_id:
            phone_id = current_app.config.get('WHATSAPP_PHONE_NUMBER_ID')
            if not phone_id:
                load_dotenv()
                phone_id = os.environ.get('WHATSAPP_PHONE_NUMBER_ID')
            
        return f"https://graph.facebook.com/v22.0/{phone_id}/messages"

    @staticmethod
    def get_business_account_id(admin_id=None):
        """
        Fetches the WhatsApp Business Account ID.
        First tries to get it from GlobalSettings, then config, then API.
        """
        # Retrieve from GlobalSettings
        try:
            from app.models.global_settings import GlobalSettings
            settings = GlobalSettings.query.first()
            if settings and settings.whatsapp_business_account_id:
                return settings.whatsapp_business_account_id
        except Exception as e:
            current_app.logger.error(f"Error fetching WABA ID from DB: {e}")

        # Try config first
        config_waba_id = current_app.config.get('WHATSAPP_BUSINESS_ACCOUNT_ID')
        
        # Fallback to env direct read if not in Flask config
        if not config_waba_id:
            try:
                # Explicitly load from project root .env
                project_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
                env_path = os.path.join(project_root, '.env')
                load_dotenv(env_path, override=True)
                current_app.logger.info(f"Loaded .env from {env_path}")
            except Exception as e:
                current_app.logger.error(f"Failed to load .env: {e}")
            
            config_waba_id = os.environ.get('WHATSAPP_BUSINESS_ACCOUNT_ID')
            
        if config_waba_id:
            return config_waba_id

        # Fallback to API lookup
        phone_id = current_app.config.get('WHATSAPP_PHONE_NUMBER_ID')
        if not phone_id:
             # Try OS Environ as a last resort (config.py should have loaded it)
             phone_id = os.environ.get('WHATSAPP_PHONE_NUMBER_ID')
        
        # Debugging Print
        print(f"DEBUG: WhatsAppService.get_business_account_id -> PHONE_ID: {phone_id}")

        if not phone_id:
            current_app.logger.error("WHATSAPP_PHONE_NUMBER_ID not configured.")
            # Debug info
            current_app.logger.error(f"Current Env Vars (partial): {list(os.environ.keys())}")
            raise ValueError("WHATSAPP_PHONE_NUMBER_ID missing in configuration (checked Flask config and os.environ)")

        url = f"https://graph.facebook.com/v22.0/{phone_id}"
        params = {"fields": "business_account"}
        try:
            response = requests.get(url, headers=WhatsAppService.get_headers(admin_id), params=params)
            response.raise_for_status()
            data = response.json()
            if 'business_account' in data:
                return data['business_account'].get('id')
            current_app.logger.error(f"Could not find business_account in response: {data}")
            raise ValueError(f"API response missing business_account. Response: {data}")
        except Exception as e:
            current_app.logger.error(f"Error fetching WABA ID: {e}")
            raise e

    @staticmethod
    def get_templates(admin_id=None):
        """
        Fetches all message templates from the WhatsApp Business Account.
        """
        try:
            waba_id = WhatsAppService.get_business_account_id(admin_id)
        except Exception as e:
            current_app.logger.error(f"Failed to fetch templates: {e}")
            return {"error": f"Could not retrieve WhatsApp Business Account ID: {str(e)}"}

        if not waba_id:
            current_app.logger.error("Failed to fetch templates: WABA ID is missing.")
            return {"error": "Could not retrieve WhatsApp Business Account ID (Unknown Reason)"}

        url = f"https://graph.facebook.com/v22.0/{waba_id}/message_templates"
        # Fetch up to 100 templates
        params = {"limit": 100}
        
        try:
            response = requests.get(url, headers=WhatsAppService.get_headers(admin_id), params=params)
            response.raise_for_status()
            return response.json()
        except requests.exceptions.RequestException as e:
            error_msg = f"HTTP error fetching WhatsApp templates: {e}"
            if hasattr(e.response, 'text'):
                error_msg += f" - Response: {e.response.text}"
            current_app.logger.error(error_msg)
            return {"error": str(e)}
        except Exception as e:
            current_app.logger.error(f"Unexpected error fetching templates: {e}")
            return {"error": str(e)}

    @staticmethod
    def _get_template_for_trigger(admin_id, trigger_type):
        """
        Retrieves the template name configured for a specific trigger.
        Returns None if no rule exists or if default should be used.
        """
        try:
            rule = AutomationRule.query.filter_by(admin_id=admin_id, trigger_type=trigger_type, is_active=True).first()
            if rule:
                return rule.template_name
        except Exception as e:
            current_app.logger.error(f"Error fetching automation rule for {trigger_type}: {e}")
        return None

    @staticmethod
    def clean_phone_number(phone):
        """
        Normalizes phone number for WhatsApp:
        1. Removes non-digits.
        2. Removes leading '+' (handled by filter digit).
        3. Removes leading '00' if present.
        4. If number starts with '3' and length is 10, assumes IT mobile without prefix -> adds '39'.
        """
        if not phone:
            return ""
        
        # Remove spaces, dashes, parentheses, pluses
        clean = "".join(filter(str.isdigit, str(phone)))
        
        # Remove leading '00'
        if clean.startswith('00'):
            clean = clean[2:]
        
        # Heuristic for Italian numbers
        # If length is 10 and starts with 3 (e.g. 3331234567), it's missing the 39 prefix
        if len(clean) == 10 and clean.startswith('3'):
            clean = '39' + clean
            
        return clean

    @staticmethod
    def send_hello_world(to, admin_id=None):
        """
        Sends the hello_world template message.
        """
        clean_to = WhatsAppService.clean_phone_number(to)
        payload = {
            "messaging_product": "whatsapp",
            "to": clean_to,
            "type": "template",
            "template": {
                "name": "hello_world",
                "language": {"code": "en_US"}
            }
        }
        try:
            print(f"Sending hello_world to {clean_to}")
            response = requests.post(WhatsAppService.get_base_url(admin_id), headers=WhatsAppService.get_headers(admin_id), json=payload)
            print(f"Response: {response.text}")
            return response.json()
        except Exception as e:
            print(f"Error sending hello_world: {e}")
            return {"error": str(e)}

    @staticmethod
    def send_generic_template(to, template_name, language_code="it", components=None, admin_id=None):
        """
        Sends any WhatsApp template message.
        
        :param to: Recipient phone number
        :param template_name: Name of the template (e.g., "booking_reminder")
        :param language_code: Language code (default "it")
        :param components: List of components (header, body, buttons) properly formatted for WhatsApp API.
                           If None, sends template without parameters.
        :param admin_id: ID of the admin/store to use for credentials
        """
        clean_to = WhatsAppService.clean_phone_number(to)
        
        payload = {
            "messaging_product": "whatsapp",
            "to": clean_to,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": language_code}
            }
        }
        
        if components:
            payload["template"]["components"] = components

        try:
            current_app.logger.info(f"Sending generic template '{template_name}' to {clean_to} with params: {components}")
            response = requests.post(WhatsAppService.get_base_url(admin_id), headers=WhatsAppService.get_headers(admin_id), json=payload)
            
            if response.status_code != 200:
                current_app.logger.error(f"WhatsApp API Error: {response.text}")
                
            return response.json()
        except Exception as e:
            current_app.logger.error(f"Error sending generic template: {e}")
            return {"error": str(e)}

    @staticmethod
    def send_template_reminder(booking, template_name=None, log_message_type='reminder', language_code="it"):
        """
        Sends a WhatsApp Template message for booking reminder.
        :param booking: Booking object
        :param template_name: Optional override for template name
        :param log_message_type: Type string for CommunicationLog (default: 'reminder')
        :param language_code: Language code (default: 'it')
        """
        if not booking.customer or not booking.customer.phone:
            print(f"Skipping booking {booking.id}: No customer phone.")
            return False

        clean_to = WhatsAppService.clean_phone_number(booking.customer.phone)
        
        # Prepare variables
        customer_name = booking.customer.name
        date_str = booking.datetime.strftime("%d/%m/%Y")
        time_str = booking.datetime.strftime("%H:%M")
        
        # Get services summary
        services = [bs.service.name for bs in booking.booking_services]
        service_str = ", ".join(services) if services else "Servizio Generico"

        # Determine template name
        if not template_name:
            template_name = WhatsAppService._get_template_for_trigger(booking.admin_id, 'booking_reminder')
        
        if not template_name:
            current_app.logger.warning(f"No automation rule found for 'booking_reminder' (Admin {booking.admin_id}). Skipping.")
            return False

        # Determine language and flow status
        # Force English for known flow templates that are only available in EN
        if template_name == 'booking_reminder_flow':
            language_code = "en"

        payload = {
            "messaging_product": "whatsapp",
            "to": clean_to,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": language_code},
                "components": [
                    {
                        "type": "body",
                        "parameters": [
                            {"type": "text", "parameter_name": "nome_cliente", "text": customer_name},
                            {"type": "text", "parameter_name": "data_prenotazione", "text": date_str},
                            {"type": "text", "parameter_name": "ora_prenotazione", "text": time_str},
                            {"type": "text", "parameter_name": "servizi_prenotati", "text": service_str}
                        ]
                    }
                ]
            }
        }
        
        # Check if Flow is configured or implied by template name
        # We check store settings for flow_id if needed, but here we just check template name
        is_flow_template = template_name and ('flow' in template_name or 'reminder_flow' in template_name)
        
        if is_flow_template:
             # Add Flow Button
             WhatsAppService._add_flow_button_component(payload, booking)
        else:
             # Fallback to Quick Replies
             payload['template']['components'].extend([
                    {
                        "type": "button",
                        "sub_type": "quick_reply",
                        "index": "0", # First button (Confirm)
                        "parameters": [
                            {"type": "payload", "payload": f"confirm_{booking.id}"}
                        ]
                    },
                    {
                        "type": "button",
                        "sub_type": "quick_reply",
                        "index": "1", # Second button (Cancel)
                        "parameters": [
                            {"type": "payload", "payload": f"cancel_{booking.id}"}
                        ]
                    }
             ])

        try:
            response = requests.post(WhatsAppService.get_base_url(booking.admin_id), headers=WhatsAppService.get_headers(booking.admin_id), json=payload)
            response_data = response.json()
            
            status = 'sent' if response.status_code == 200 else 'failed'
            error_details = json.dumps(response_data) if response.status_code != 200 else None
            external_id = response_data.get('messages', [{}])[0].get('id')

            # Log
            log = CommunicationLog(
                customer_id=booking.customer_id,
                booking_id=booking.id,
                direction='outbound',
                message_type=log_message_type,
                status=status,
                message_body=f"Reminder for {date_str} {time_str}",
                external_id=external_id,
                error_details=error_details
            )
            db.session.add(log)
            db.session.commit()

            if response.status_code != 200:
                print(f"Failed to send WhatsApp to {booking.customer.phone}: {response.text}")
                return response_data  # Return full error data
            
            return response_data # Return success data too for inspection

        except Exception as e:
            print(f"Exception sending WhatsApp: {e}")
            # Log exception
            log = CommunicationLog(
                customer_id=booking.customer_id,
                booking_id=booking.id,
                direction='outbound',
                message_type='reminder',
                status='failed',
                error_details=str(e)
            )
            db.session.add(log)
            db.session.commit()
            return {"error": str(e)}

    @staticmethod
    def handle_webhook(data, admin_id=None):
        """
        Processes incoming webhook data (messages, statuses).
        :param data: The webhook JSON payload
        :param admin_id: The identified tenant (admin) ID based on WABA ID
        """
        try:
            entry = data.get('entry', [])[0]
            changes = entry.get('changes', [])[0]
            value = changes.get('value', {})
            
            # Modalità Coesistenza: Gestione dei messaggi inviati dal telefono del business
            if 'smb_message_echoes' in value:
                echo = value['smb_message_echoes'][0]
                current_app.logger.info(f"🔄 Coesistenza Echo: Messaggio inviato dal telefono del business: {echo}")
                # Qui potresti salvare il messaggio nei CommunicationLog come 'outbound' manuale

            if 'messages' in value:
                message = value['messages'][0]
                sender_phone = message.get('from')
                msg_type = message.get('type')
                
                # Handle Button Reply (Interactive)
                if msg_type == 'interactive':
                    interactive = message.get('interactive', {})
                    current_app.logger.info(f"Interactive message received: {interactive}")
                    
                    if interactive.get('type') == 'button_reply':
                        # The payload is usually inside 'id' for button replies, but let's check both
                        button_reply = interactive.get('button_reply', {})
                        payload = button_reply.get('id') or button_reply.get('payload')
                        
                        current_app.logger.info(f"Button payload extracted: {payload}")
                        
                        WhatsAppService.process_booking_response(sender_phone, payload, message.get('id'))

                    elif interactive.get('type') == 'nfm_reply':
                        # Handle Flow Response
                        print("👉 nfm_reply ricevuto! Inizio elaborazione...")
                        nfm_reply = interactive.get('nfm_reply', {})
                        response_json = nfm_reply.get('response_json', '{}')
                        body = nfm_reply.get('body', '')
                        
                        # Parse the JSON response from the flow
                        try:
                            flow_response = json.loads(response_json)
                            print(f"📄 Flow Response JSON decodificato: {json.dumps(flow_response, indent=2)}")
                            
                            # Extract booking ID from flow response
                            booking_id = flow_response.get('booking_id')
                            
                            selection = flow_response.get('screen_0_Seleziona_una_scelta_0', '') or flow_response.get('selection', '')
                            print(f"🔍 Dati estratti: booking_id={booking_id}, selection={selection}")
                            
                            if not booking_id:
                                current_app.logger.warning("No booking_id in flow response.")
                                # Try to extract from selection if it follows "0_Confermo_ID" pattern? No, user JSON has simple IDs.
                                pass

                            if booking_id:
                                # Determine action from selection
                                # selection is "0_Confermo" or "1_Disdico"
                                if "Confermo" in selection:
                                    action = 'confirm'
                                elif "Disdico" in selection:
                                    action = 'cancel'
                                else:
                                    current_app.logger.warning(f"Unknown selection: {selection}")
                                    action = None

                                if action:
                                    print(f"🚀 Azione determinata: {action} per Booking {booking_id}")
                                    
                                    # Use the existing process_booking_response logic
                                    # We construct a payload string like "confirm_{id}" or "cancel_{id}"
                                    payload_str = f"{action}_{booking_id}"
                                    WhatsAppService.process_booking_response(sender_phone, payload_str, message.get('id'))
                                else:
                                    print("❌ Nessuna azione valida determinata dalla selezione.")
                            else:
                                current_app.logger.error("Could not identify booking_id from Flow response")
                                
                        except json.JSONDecodeError:
                            current_app.logger.error("Failed to decode Flow response JSON")
                        except Exception as e:
                            current_app.logger.error(f"Error processing Flow nfm_reply: {e}")
                            traceback.print_exc()

                # Handle Text Reply (Fallback)
                elif msg_type == 'text':
                    # text_body = message['text']['body'].lower()
                    pass

        except Exception as e:
            print(f"Error handling webhook: {e}")

    @staticmethod
    def process_booking_response(phone, payload, msg_id):
        """
        Updates booking based on payload: confirm_{id} or cancel_{id}
        Uses BookingStatusService to ensure consistency and trigger automation.
        """
        from app.services.booking_service import BookingService as BookingStatusService

        try:
            current_app.logger.info(f"Processing booking response. Phone: {phone}, Payload: {payload}")
            
            if not payload:
                current_app.logger.warning("Empty payload received")
                return

            try:
                action, booking_id = payload.split('_')
                booking_id = int(booking_id)
            except ValueError:
                current_app.logger.error(f"Invalid payload format: {payload}")
                return
            
            booking = Booking.query.get(booking_id)
            if not booking:
                current_app.logger.error(f"Booking {booking_id} not found.")
                return

            current_app.logger.info(f"Found booking {booking.id}. Current status: {booking.status}")

            # Authorization Check
            sender_clean = WhatsAppService.clean_phone_number(phone)
            customer_clean = WhatsAppService.clean_phone_number(booking.customer.phone)

            if customer_clean and sender_clean != customer_clean:
                current_app.logger.warning(f"Unauthorized attempt to modify booking {booking.id}. Sender: {sender_clean}, Owner: {customer_clean}")
                WhatsAppService.send_text_message(phone, "Non sei autorizzato a modificare questa prenotazione.", booking.admin_id)
                return

            new_status = None
            response_text = ""

            if action == 'confirm':
                new_status = 'confirmed'
                response_text = "Grazie! La tua prenotazione è confermata."
            elif action == 'cancel':
                new_status = 'cancelled'
                # Note: We rely on the template for the main notification.
                # response_text can be kept as a simple ACK or removed if the template is instant.
                response_text = "La tua richiesta di cancellazione è stata elaborata."
            
            if new_status:
                current_app.logger.info(f"Updating status to {new_status}")
                
                # Use BookingStatusService to handle the update and side effects (logging, socket, webhook, automation)
                updated = BookingStatusService.update_status(
                    booking=booking,
                    new_status=new_status,
                    reason=f"WhatsApp response: {action}",
                    notify_whatsapp=True # This triggers queue_message for 'booking_cancelled' or 'booking_created' (confirmation)
                )

                if updated:
                    db.session.commit()
                    current_app.logger.info("Database updated via BookingStatusService")
                    
                    # Optional: Send a simple text ACK if the user expects immediate feedback 
                    # before the template arrives (or if template fails).
                    # However, to avoid "double message" perception, we might skip this 
                    # if we are sure the template will be sent.
                    # Given the user complained about duplicates, let's ONLY send this if status was NOT updated 
                    # (idempotency) or if it's a confirmation (where maybe we don't send a template?).
                    
                    # actually, update_status queues 'booking_cancelled' template. 
                    # So for cancellation, we should NOT send a text message if we want to avoid duplicates.
                    if new_status == 'confirmed':
                        # For confirmation, update_status queues 'booking_created' (maybe). 
                        # Let's send a text ACK just in case.
                        WhatsAppService.send_text_message(phone, response_text, booking.admin_id)
                    # For cancelled, do nothing here, let the template be the response.

                else:
                    current_app.logger.info("Status already matches, skipping update")
                    # Idempotency: If already cancelled/confirmed, send a reminder of the status.
                    if booking.status == 'cancelled':
                        WhatsAppService.send_text_message(phone, "La prenotazione risulta già annullata.", booking.admin_id)
                    elif booking.status == 'confirmed':
                        WhatsAppService.send_text_message(phone, "La prenotazione è già confermata.", booking.admin_id)

        except Exception as e:
            current_app.logger.error(f"Error processing response: {e}")
            db.session.rollback()

    @staticmethod
    def send_booking_created_template(booking):
        """
        Sends the 'booking_created' template message.
        Template variables:
        {{nome_cliente}} (1)
        {{data_prenotazione}} (2)
        {{ora_prenotazione}} (3)
        {{nome_animale}} (4)
        {{servizi_prenotati}} (5)
        {{nome_sede}} (6)
        """
        if not booking.customer or not booking.customer.phone:
            return False

        clean_to = WhatsAppService.clean_phone_number(booking.customer.phone)
        
        # Prepare variables
        customer_name = booking.customer.name
        date_str = booking.datetime.strftime("%d/%m/%Y")
        time_str = booking.datetime.strftime("%H:%M")
        
        # Animal Name
        # Assuming booking has booking_animals or directly animal relation
        # In current model, Booking has booking_animals (many-to-many link)
        # We take the first animal name for simplicity, or join them
        animal_names = [ba.animal.name for ba in booking.booking_animals if ba.animal]
        if not animal_names:
             # Fallback if accessed via booking_services or other way
             animal_names = []
             for bs in booking.booking_services:
                 if bs.animal and bs.animal.name not in animal_names:
                     animal_names.append(bs.animal.name)
        
        animal_str = ", ".join(animal_names) if animal_names else "il tuo amico a 4 zampe"

        # Services
        services = [bs.service.name for bs in booking.booking_services]
        service_str = ", ".join(services) if services else "Servizio prenotato"

        # Store Info
        store_name = "GroomMe"
        # Try to get store settings
        try:
            from app.models.store_settings import StoreSettings
            # Assuming single admin/store for now or linked via booking.admin_id
            settings = StoreSettings.query.filter_by(admin_id=booking.admin_id).first()
            if settings and settings.store_name:
                store_name = settings.store_name
        except Exception:
            pass

        # Payload
        # Determine template name
        template_name = WhatsAppService._get_template_for_trigger(booking.admin_id, 'booking_created')
        if not template_name:
            current_app.logger.warning(f"No automation rule found for 'booking_created' (Admin {booking.admin_id}). Skipping.")
            return False

        # Determine language and flow status
        language_code = "it"
        is_flow_template = 'flow' in template_name.lower()
        # if is_flow_template:
        #    language_code = "en"

        payload = {
            "messaging_product": "whatsapp",
            "to": clean_to,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": language_code},
                "components": [
                    {
                        "type": "body",
                        "parameters": [
                            {"type": "text", "parameter_name": "nome_cliente", "text": customer_name},
                            {"type": "text", "parameter_name": "data_prenotazione", "text": date_str},
                            {"type": "text", "parameter_name": "ora_prenotazione", "text": time_str},
                            {"type": "text", "parameter_name": "nome_animale", "text": animal_str},
                            {"type": "text", "parameter_name": "servizi_prenotati", "text": service_str}
                            # Note: Removed "nome_sede" because the live template seems to expect 5 params
                        ]
                    }
                ]
            }
        }
        
        # Add Flow Button if needed
        if is_flow_template:
             WhatsAppService._add_flow_button_component(payload, booking)

        try:
            current_app.logger.info(f"Sending booking_created template ({template_name}) to {clean_to}")
            response = requests.post(WhatsAppService.get_base_url(booking.admin_id), headers=WhatsAppService.get_headers(booking.admin_id), json=payload)
            response_data = response.json()
            
            # Add explicit logging of the response for debugging
            current_app.logger.info(f"WhatsApp API Response: {response.status_code} - {response.text}")
            
            status = 'sent' if response.status_code == 200 else 'failed'
            
            # Log
            log = CommunicationLog(
                customer_id=booking.customer_id,
                booking_id=booking.id,
                direction='outbound',
                message_type='confirmation',
                status=status,
                message_body=f"Confirmation for {date_str}",
                external_id=response_data.get('messages', [{}])[0].get('id'),
                error_details=json.dumps(response_data) if response.status_code != 200 else None
            )
            db.session.add(log)
            db.session.commit()
            
            if response.status_code != 200:
                current_app.logger.error(f"Failed to send template: {response.text}")
                return False
                
            return True
        except Exception as e:
            current_app.logger.error(f"Exception sending confirmation template: {e}")
            return False

    @staticmethod
    def validate_flow_token(token, booking_id):
        """
        Validates that the flow_token follows the mandatory format: booking_{id_prenotazione}
        """
        if not token:
            return False, "flowToken mancante"
            
        expected = f"booking_{booking_id}"
        if token != expected:
            return False, f"flowToken non conforme al formato {expected}"
            
        return True, None

    @staticmethod
    def _add_flow_button_component(payload, booking):
        """Adds the flow button component to the payload with validated token."""
        # Generate token
        flow_token = f"booking_{booking.id}"
        
        # Self-Validation (Defense in Depth)
        is_valid, error = WhatsAppService.validate_flow_token(flow_token, booking.id)
        if not is_valid:
            current_app.logger.error(f"Flow Token Generation Error: {error}")
            # Should we raise? For now, log critical error as per requirement "Verifica che..."
            
        # Ensure components list exists
        if 'components' not in payload['template']:
            payload['template']['components'] = []
            
        payload['template']['components'].append({
            "type": "button",
            "sub_type": "flow",
            "index": "0",
            "parameters": [
                {
                    "type": "action",
                    "action": {
                        "flow_token": flow_token,
                        "flow_action_data": {
                            "booking_id": str(booking.id)
                        }
                    }
                }
            ]
        })

    @staticmethod
    def send_booking_updated_template(booking):
        """
        Sends the 'booking_updated' template message.
        """
        if not booking.customer or not booking.customer.phone:
            return False

        clean_to = WhatsAppService.clean_phone_number(booking.customer.phone)
        
        # Prepare variables
        customer_name = booking.customer.name
        date_str = booking.datetime.strftime("%d/%m/%Y")
        time_str = booking.datetime.strftime("%H:%M")
        
        # Animal & Services (Reused logic)
        animal_names = [ba.animal.name for ba in booking.booking_animals if ba.animal]
        if not animal_names:
             for bs in booking.booking_services:
                 if bs.animal and bs.animal.name not in animal_names:
                     animal_names.append(bs.animal.name)
        animal_str = ", ".join(animal_names) if animal_names else "il tuo amico a 4 zampe"
        services = [bs.service.name for bs in booking.booking_services]
        service_str = ", ".join(services) if services else "Servizio prenotato"

        # Determine template name
        template_name = WhatsAppService._get_template_for_trigger(booking.admin_id, 'booking_updated')
        if not template_name:
            current_app.logger.warning(f"No automation rule found for 'booking_updated' (Admin {booking.admin_id}). Skipping.")
            return False

        # Determine language and flow status
        language_code = "it"
        is_flow_template = 'flow' in template_name.lower()
        # if is_flow_template:
        #    language_code = "en"

        payload = {
            "messaging_product": "whatsapp",
            "to": clean_to,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": language_code},
                "components": [
                    {
                        "type": "body",
                        "parameters": [
                            {"type": "text", "parameter_name": "nome_cliente", "text": customer_name},
                            {"type": "text", "parameter_name": "nuova_data", "text": date_str},
                            {"type": "text", "parameter_name": "nuova_ora", "text": time_str},
                            {"type": "text", "parameter_name": "nome_animale", "text": animal_str},
                            {"type": "text", "parameter_name": "servizi_prenotati", "text": service_str}
                            # Removed "nome_sede" to align with 5-param structure
                        ]
                    }
                ]
            }
        }
        
        # Add Flow Button if needed
        if is_flow_template:
             WhatsAppService._add_flow_button_component(payload, booking)

        return WhatsAppService._send_template_payload(booking, payload, "update")

    @staticmethod
    def send_booking_cancelled_template(booking):
        """
        Sends the 'booking_cancelled' template message.
        """
        if not booking.customer or not booking.customer.phone:
            return False

        clean_to = WhatsAppService.clean_phone_number(booking.customer.phone)
        
        # Prepare variables
        customer_name = booking.customer.name
        date_str = booking.datetime.strftime("%d/%m/%Y")
        time_str = booking.datetime.strftime("%H:%M")
        
        # Store Info
        store_name = "GroomMe"
        try:
            from app.models.store_settings import StoreSettings
            settings = StoreSettings.query.filter_by(admin_id=booking.admin_id).first()
            if settings and settings.store_name:
                store_name = settings.store_name
        except Exception:
            pass

        # Determine template name
        template_name = WhatsAppService._get_template_for_trigger(booking.admin_id, 'booking_cancelled')
        if not template_name:
            current_app.logger.warning(f"No automation rule found for 'booking_cancelled' (Admin {booking.admin_id}). Skipping.")
            return False

        payload = {
            "messaging_product": "whatsapp",
            "to": clean_to,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": "it"},
                "components": [
                    {
                        "type": "body",
                        "parameters": [
                            {"type": "text", "parameter_name": "nome_cliente", "text": customer_name},
                            {"type": "text", "parameter_name": "data_prenotazione", "text": date_str},
                            {"type": "text", "parameter_name": "ora_prenotazione", "text": time_str}
                            # Removed "nome_sede" to align with standard structure if needed
                        ]
                    }
                ]
            }
        }
        return WhatsAppService._send_template_payload(booking, payload, "cancellation")

    @staticmethod
    def _send_template_payload(booking, payload, msg_type):
        """Helper to send payload and log"""
        try:
            current_app.logger.info(f"Sending {msg_type} template to {payload['to']}")
            response = requests.post(WhatsAppService.get_base_url(booking.admin_id), headers=WhatsAppService.get_headers(booking.admin_id), json=payload)
            response_data = response.json()
            
            status = 'sent' if response.status_code == 200 else 'failed'
            
            log = CommunicationLog(
                customer_id=booking.customer_id,
                booking_id=booking.id,
                direction='outbound',
                message_type=msg_type,
                status=status,
                message_body=f"Template {payload['template']['name']}",
                external_id=response_data.get('messages', [{}])[0].get('id'),
                error_details=json.dumps(response_data) if response.status_code != 200 else None
            )
            db.session.add(log)
            db.session.commit()
            
            if response.status_code != 200:
                current_app.logger.error(f"Failed to send template: {response.text}")
                return False
            return True
        except Exception as e:
            current_app.logger.error(f"Exception sending {msg_type} template: {e}")
            return False

    @staticmethod
    def send_booking_confirmation(booking):
        """
        Sends a detailed booking confirmation message.
        Tries to use the 'booking_created' template first. 
        """
        if WhatsAppService.send_booking_created_template(booking):
            return True
            
        current_app.logger.warning("Template send failed. No fallback available as hardcoded logic has been removed.")
        return False

    @staticmethod
    def schedule_future_reminders(booking):
        """
        Pre-calculates and queues future reminders (booking_reminder, batch_reminder) 
        for a newly created or updated booking.
        """
        try:
            # Check if service is enabled
            settings = AutoMessageSettings.query.get(booking.admin_id)
            if settings and not settings.service_enabled:
                return False

            import pytz
            rome_tz = pytz.timezone('Europe/Rome')
            now_utc = datetime.utcnow()

            # Clean existing pending reminders for this booking to avoid duplicates on update
            AutoMessageSend.query.filter_by(
                booking_id=booking.id,
                status='pending'
            ).filter(
                AutoMessageSend.message_type.in_(['booking_reminder', 'batch_reminder'])
            ).delete(synchronize_session=False)

            # Fetch active rules
            rules = AutomationRule.query.filter(
                AutomationRule.admin_id == booking.admin_id,
                AutomationRule.is_active == True,
                AutomationRule.trigger_type.in_(['booking_reminder', 'batch_reminder'])
            ).all()

            for rule in rules:
                try:
                    config = json.loads(rule.trigger_config or '{}')
                    scheduled_at = None
                    metadata = {
                        "template_name": rule.template_name,
                        "rule_id": rule.id
                    }

                    if rule.trigger_type == 'booking_reminder':
                        offset_minutes = config.get('offset_minutes', 0)
                        # booking.datetime is naive UTC usually, let's treat it as UTC if that's standard
                        # Wait, booking.datetime is stored as naive Europe/Rome in DB in this project!
                        # Let's convert booking.datetime (Rome) to UTC for scheduling
                        booking_dt_rome = rome_tz.localize(booking.datetime)
                        booking_dt_utc = booking_dt_rome.astimezone(pytz.utc).replace(tzinfo=None)
                        
                        scheduled_at = booking_dt_utc - timedelta(minutes=offset_minutes)

                    elif rule.trigger_type == 'batch_reminder':
                        scheduled_time_str = config.get('scheduled_time', '10:00')
                        status_filter = config.get('status_filter', 'attesa')
                        metadata['status_filter'] = status_filter
                        
                        # Batch reminder usually means "Send at HH:MM the day before the booking"
                        # Or if we want to follow the previous batch logic: "run at 10:00, pick bookings for today and tomorrow"
                        # If a booking is on Tuesday, we should send the reminder on Monday at 10:00.
                        # What if booking is Monday at 15:00? The batch run at Monday 10:00 should pick it up.
                        # So scheduled_date = booking.date() if we want same day, or booking.date() - 1 for day before.
                        # Let's use the day before as standard for "Promemoria Batch".
                        # Actually, if we send the day before, let's calculate:
                        h, m = map(int, scheduled_time_str.split(':'))
                        
                        # Data prenotazione (Rome timezone)
                        booking_date = booking.datetime.date()
                        
                        # Reminder date: Giorno precedente
                        reminder_date = booking_date - timedelta(days=1)
                        
                        # Combina data e ora
                        reminder_dt_rome = datetime.combine(reminder_date, datetime.min.time()).replace(hour=h, minute=m)
                        reminder_dt_rome = rome_tz.localize(reminder_dt_rome)
                        scheduled_at = reminder_dt_rome.astimezone(pytz.utc).replace(tzinfo=None)

                    # Only queue if it's in the future (or if it's today's batch just generated)
                    # For batch reminders generated "today" for "tomorrow", the scheduled time (e.g. 10:00 today) 
                    # might have just passed (e.g. it's 10:05). If we strictly check scheduled_at > now_utc, 
                    # we might skip it. Let's allow a small grace period or just queue it and let worker send it immediately.
                    if scheduled_at:
                        if scheduled_at > (now_utc - timedelta(hours=24)):
                            target_channels = WhatsAppService.get_target_channels(booking)
                            if not target_channels:
                                current_app.logger.info(f"Skipped pre-queueing {rule.trigger_type} for booking {booking.id} because no channels are enabled.")
                            else:
                                for ch in target_channels:
                                    msg = AutoMessageSend(
                                        admin_id=booking.admin_id,
                                        booking_id=booking.id,
                                        message_type=rule.trigger_type,
                                        scheduled_at=scheduled_at,
                                        status='pending',
                                        retry_count=0,
                                        content_snapshot=json.dumps(metadata),
                                        channel=ch
                                    )
                                    db.session.add(msg)
                                    current_app.logger.info(f"Pre-queued {rule.trigger_type} for booking {booking.id} at {scheduled_at} via {ch}")
                        else:
                            current_app.logger.info(f"Skipped pre-queueing {rule.trigger_type} for booking {booking.id} because {scheduled_at} is too far in the past.")

                except Exception as rule_err:
                    current_app.logger.error(f"Error processing rule {rule.id} for booking {booking.id}: {rule_err}")

            # Note: We commit here to ensure the queue records are persisted
            db.session.commit()
            return True
        except Exception as e:
            current_app.logger.error(f"Error in schedule_future_reminders: {e}")
            db.session.rollback()
            return False

    @staticmethod
    def get_target_channels(booking):
        """
        Determines the channels to use for a booking message.
        Follows priority logic:
        1. Customer preferred channel (if enabled in store settings and global settings)
        2. All enabled channels in store settings (if no preference or preference disabled)
        """
        try:
            from app.models.store_settings import StoreSettings
            from app.models.global_settings import GlobalSettings
            
            settings = StoreSettings.query.filter_by(admin_id=booking.admin_id).first()
            global_settings = GlobalSettings.query.first()
            
            if not settings:
                return ['whatsapp'] # fallback default
            
            enabled_channels = []
            
            # Check if enabled by groomer AND configured globally (or via env)
            wa_token = (global_settings.whatsapp_access_token if global_settings else None) or current_app.config.get('WHATSAPP_ACCESS_TOKEN')
            wa_phone_id = (global_settings.whatsapp_phone_number_id if global_settings else None) or current_app.config.get('WHATSAPP_PHONE_NUMBER_ID')
            tg_token = (global_settings.telegram_bot_token if global_settings else None) or current_app.config.get('TELEGRAM_BOT_TOKEN')
            sms_key = (global_settings.sms_api_key if global_settings else None) or current_app.config.get('SMS_API_KEY')

            if getattr(settings, 'is_whatsapp_enabled', True) and wa_token and wa_phone_id:
                enabled_channels.append('whatsapp')
            if getattr(settings, 'is_telegram_enabled', True) and tg_token:
                enabled_channels.append('telegram')
            if getattr(settings, 'is_sms_enabled', True) and sms_key:
                enabled_channels.append('sms')
                
            if not enabled_channels:
                return []
                
            customer = booking.customer
            if customer and getattr(customer, 'preferred_channel', None):
                pref = customer.preferred_channel.lower()
                if pref in enabled_channels:
                    return [pref]
                    
            return enabled_channels
        except Exception as e:
            current_app.logger.error(f"Error determining target channels: {e}")
            return ['whatsapp'] # safe fallback

    @staticmethod
    def queue_message(booking, message_type, scheduled_at=None, metadata=None, channel=None):
        """
        Queues a message to be sent.
        If channel is not explicitly provided (or provided as fallback 'whatsapp'), 
        it will calculate the target channels based on priority logic and queue one for each.
        """
        try:
            # Check if service is enabled
            settings = AutoMessageSettings.query.get(booking.admin_id)
            if not settings:
                current_app.logger.info(f"Creating default AutoMessageSettings for admin {booking.admin_id}")
                settings = AutoMessageSettings(admin_id=booking.admin_id, service_enabled=True, quota_total=50)
                db.session.add(settings)
                db.session.commit()
            
            if not settings.service_enabled:
                current_app.logger.info(f"WhatsApp service disabled for admin {booking.admin_id}. Skipping queue.")
                return False
            
            if not metadata or not metadata.get('template_name'):
                rule = AutomationRule.query.filter_by(admin_id=booking.admin_id, trigger_type=message_type, is_active=True).first()
                if not rule:
                     current_app.logger.warning(f"⚠️ [MISSING RULE] No active AutomationRule found for '{message_type}' (Admin {booking.admin_id}).")
                else:
                     current_app.logger.info(f"Found rule '{rule.template_name}' for trigger '{message_type}'")
                     # Note: we ignore rule.channel here to favor the dynamic priority logic
                     pass

            if not scheduled_at:
                scheduled_at = datetime.utcnow()
                
            # Determine channels to send to
            # Only use the provided channel if explicitly forced, otherwise use priority logic
            target_channels = WhatsAppService.get_target_channels(booking)
            if not target_channels:
                current_app.logger.info(f"No channels enabled for admin {booking.admin_id}. Skipping queue.")
                return False

            success = True
            for ch in target_channels:
                existing = AutoMessageSend.query.filter_by(
                    booking_id=booking.id,
                    message_type=message_type,
                    channel=ch,
                    status='pending'
                ).first()
                
                if existing:
                    current_app.logger.info(f"Message {message_type} for booking {booking.id} already queued on {ch} (ID: {existing.id}). Skipping duplicate.")
                    continue

                msg = AutoMessageSend(
                    admin_id=booking.admin_id,
                    booking_id=booking.id,
                    message_type=message_type,
                    scheduled_at=scheduled_at,
                    status='pending',
                    retry_count=0,
                    content_snapshot=json.dumps(metadata) if metadata else None,
                    channel=ch
                )
                db.session.add(msg)
                current_app.logger.info(f"Queued {message_type} for booking {booking.id} at {scheduled_at} via {ch}")

            db.session.commit()
            return success
        except Exception as e:
            current_app.logger.error(f"Error queuing message: {e}")
            return False

    @staticmethod
    def process_single_message(message_id):
        """
        Processes a single message by ID.
        Returns True if successful, False otherwise.
        """
        try:
            msg = AutoMessageSend.query.get(message_id)
            if not msg:
                current_app.logger.error(f"[WhatsApp] Message {message_id} not found")
                return False
                
            booking = Booking.query.get(msg.booking_id)
            if not booking:
                msg.status = 'failed'
                msg.failure_reason = "Booking not found"
                db.session.commit()
                current_app.logger.error(f"[WhatsApp] Failed to process message {msg.id}: Booking {msg.booking_id} not found")
                return False

            success = False
            error_reason = None
            
            try:
                # Pre-flight check for batch_reminder status filter
                if msg.message_type == 'batch_reminder' and msg.content_snapshot:
                    try:
                        meta = json.loads(msg.content_snapshot)
                        status_filter = meta.get('status_filter', 'attesa')
                        if booking.status != status_filter:
                            current_app.logger.info(f"Skipping {msg.message_type} for booking {booking.id}: Status is {booking.status}, requires {status_filter}")
                            msg.status = 'sent' # Mark as done so it's not retried
                            msg.failure_reason = f"Skipped: Status mismatch ({booking.status} != {status_filter})"
                            db.session.commit()
                            return True
                    except Exception as e:
                        current_app.logger.warning(f"Failed to check status filter for msg {msg.id}: {e}")

                # Skip standard reminders if booking is cancelled
                if msg.message_type == 'booking_reminder' and booking.status == 'cancelled':
                    current_app.logger.info(f"Skipping booking_reminder for cancelled booking {booking.id}")
                    msg.status = 'sent'
                    msg.failure_reason = "Skipped: Booking is cancelled"
                    db.session.commit()
                    return True

                if msg.channel == 'telegram':
                    from app.services.telegram_service import TelegramService
                    template_name = None
                    if msg.content_snapshot:
                        try:
                            meta = json.loads(msg.content_snapshot)
                            if isinstance(meta, dict):
                                template_name = meta.get('template_name')
                        except Exception:
                            pass
                    res, err = TelegramService.send_template_reminder(booking, template_name=template_name, message_type=msg.message_type)
                    success = res
                    if not success:
                        error_reason = f"Telegram error: {err}"
                elif msg.channel == 'sms':
                    from app.services.sms_service import SmsService
                    # For SMS, we construct a simple text based on message type
                    date_str = booking.datetime.strftime("%d/%m/%Y")
                    time_str = booking.datetime.strftime("%H:%M")
                    text = f"Promemoria: Hai un appuntamento il {date_str} alle {time_str} presso GroomMe."
                    if msg.message_type == 'booking_created':
                        text = f"Conferma: Il tuo appuntamento del {date_str} alle {time_str} è confermato."
                    elif msg.message_type == 'booking_cancelled':
                        text = f"Annullamento: Il tuo appuntamento del {date_str} alle {time_str} è stato annullato."
                    
                    if booking.customer and booking.customer.phone:
                        res, err = SmsService.send_message(booking.customer.phone, text)
                        success = res
                        if not success:
                            error_reason = f"SMS error: {err}"
                    else:
                        error_reason = "Customer phone missing for SMS"
                        success = False
                else:
                    if msg.message_type == 'booking_created':
                        success = WhatsAppService.send_booking_created_template(booking)
                    elif msg.message_type == 'booking_cancelled':
                        success = WhatsAppService.send_booking_cancelled_template(booking)
                    elif msg.message_type == 'booking_updated':
                        success = WhatsAppService.send_booking_updated_template(booking)
                    elif msg.message_type == 'booking_reminder_flow':
                        # booking_reminder_flow is currently in English in Meta
                        res = WhatsAppService.send_template_reminder(booking, template_name='booking_reminder_flow', language_code='en')
                        if isinstance(res, dict) and 'messages' in res:
                            success = True
                        elif res is True:
                            success = True
                        else:
                            success = False
                            error_reason = str(res)
                    elif msg.message_type in ['booking_reminder', 'batch_reminder'] or msg.message_type.startswith('booking_reminder_'):
                        # Extract metadata if available
                        template_name = None
                        log_type = 'reminder'
                        if msg.content_snapshot:
                            try:
                                meta = json.loads(msg.content_snapshot)
                                if isinstance(meta, dict):
                                    template_name = meta.get('template_name')
                                    log_type = meta.get('log_type', 'reminder')
                            except Exception:
                                current_app.logger.warning(f"Failed to parse content_snapshot for msg {msg.id}")
                        
                        # Update booking status to reminder_sent if this is a batch_reminder (to mimic old behavior)
                        # The old batch job did this. Let's do it after successful send.
                        
                        # Determine language for specific flow
                        lang = 'it'
                        if template_name == 'booking_reminder_flow':
                            lang = 'en'
                            
                        res = WhatsAppService.send_template_reminder(booking, template_name=template_name, log_message_type=log_type, language_code=lang)
                        if isinstance(res, dict) and 'messages' in res:
                            success = True
                            if msg.message_type == 'batch_reminder':
                                booking.status = 'reminder_sent'
                        elif res is True:
                            success = True
                            if msg.message_type == 'batch_reminder':
                                booking.status = 'reminder_sent'
                        else:
                            success = False
                            error_reason = str(res)
                    else:
                        # Fallback for generic/custom messages via template_id
                        if msg.template_id:
                            # Not implemented yet for custom generic messages via queue
                            # But we can add logic here later
                            error_reason = "Custom template via queue not fully implemented yet"
                        else:
                            error_reason = f"Unknown message type: {msg.message_type}"
            except Exception as e:
                error_reason = str(e)
            
            if success:
                msg.status = 'sent'
                msg.sent_at = datetime.utcnow()
                msg.failure_reason = None # Clear previous errors
                current_app.logger.info(f"[WhatsApp] Successfully sent {msg.message_type} to booking {booking.id}")
                
                # Aggiorna statistiche della regola se presente nei metadati
                if msg.content_snapshot:
                    try:
                        meta = json.loads(msg.content_snapshot)
                        rule_id = meta.get('rule_id')
                        if rule_id:
                            rule = AutomationRule.query.get(rule_id)
                            if rule:
                                rule.last_run_at = datetime.utcnow()
                                rule.last_run_status = 'success'
                                rule.last_run_count = (rule.last_run_count or 0) + 1
                    except Exception as e:
                        current_app.logger.warning(f"Failed to update rule stats: {e}")
            else:
                # Check for permanent errors (like 131030)
                is_permanent_error = False
                if error_reason and "131030" in str(error_reason):
                     is_permanent_error = True
                     error_reason = "Recipient not in allowed list (Test Mode)"
                elif error_reason and "131026" in str(error_reason):
                     is_permanent_error = True # Message undeliverable (invalid number)

                msg.retry_count += 1
                if is_permanent_error or msg.retry_count >= 3: # Max retries
                    msg.status = 'failed'
                    msg.failure_reason = error_reason or "Max retries reached"
                    current_app.logger.error(f"[WhatsApp] Permanent failure for {msg.message_type} (Booking {booking.id}): {msg.failure_reason}")
                else:
                    # Exponential backoff: 1min, 5min, 15min...
                    delay = 60 * (5 ** (msg.retry_count - 1))
                    msg.scheduled_at = datetime.utcnow() + timedelta(seconds=delay)
                    next_try = msg.scheduled_at.strftime("%H:%M:%S")
                    msg.status = 'pending' # Re-queue
                    
                    current_app.logger.warning(f"[WhatsApp] Retry {msg.retry_count}/3 scheduled for {msg.message_type} (Booking {booking.id}) at {next_try}. Reason: {error_reason}")
                    
                    if error_reason:
                         # Store last error reason even if retrying, for debugging
                         msg.failure_reason = f"Retry {msg.retry_count}: {error_reason}"
            
            db.session.commit()
            return success
            
        except Exception as e:
            current_app.logger.error(f"[WhatsApp] Critical error processing message {message_id}: {e}")
            return False

    @staticmethod
    def process_queue():
        """
        Processes pending messages in the queue.
        Should be called by a scheduler or background task.
        Uses a row-level lock (if supported by DB) or an atomic update 
        to prevent race conditions between multiple workers.
        """
        try:
            now = datetime.utcnow()
            
            # Atomic update approach to avoid race conditions:
            # We first mark the messages we are going to process as 'processing'
            # SQLite doesn't support SELECT ... FOR UPDATE well, so we use a subquery-like approach or atomic update
            
            # 1. Find candidates
            pending_msgs = AutoMessageSend.query.filter(
                AutoMessageSend.status == 'pending',
                AutoMessageSend.scheduled_at <= now
            ).limit(10).all()
            
            if not pending_msgs:
                return

            # 2. Mark them as processing atomically
            msg_ids = [m.id for m in pending_msgs]
            updated_count = db.session.query(AutoMessageSend).filter(
                AutoMessageSend.id.in_(msg_ids),
                AutoMessageSend.status == 'pending' # Ensure they are still pending
            ).update({'status': 'processing'}, synchronize_session=False)
            
            db.session.commit()
            
            if updated_count == 0:
                return # Another worker grabbed them
                
            # Re-fetch the ones we successfully locked
            locked_msgs = AutoMessageSend.query.filter(
                AutoMessageSend.id.in_(msg_ids),
                AutoMessageSend.status == 'processing'
            ).all()

            current_app.logger.info(f"[WhatsApp] Processing {len(locked_msgs)} pending messages from queue...")
            
            for msg in locked_msgs:
                WhatsAppService.process_single_message(msg.id)
                
        except Exception as e:
            current_app.logger.error(f"[WhatsApp] Critical error processing queue: {e}")
            db.session.rollback()


    @staticmethod
    def send_text_message(to, text, admin_id=None):
        payload = {
            "messaging_product": "whatsapp",
            "to": to,
            "type": "text",
            "text": {"body": text}
        }
        try:
            requests.post(WhatsAppService.get_base_url(admin_id), headers=WhatsAppService.get_headers(admin_id), json=payload)
        except Exception as e:
            print(f"Error sending text ack: {e}")
            return False
        
        return True
