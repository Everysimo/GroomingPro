import requests
from flask import current_app
from app import db
from app.models.customer import Customer
from app.models.booking import Booking, BookingStatusLog
from app.models.communication_log import CommunicationLog
from app.models.store_settings import StoreSettings
from datetime import datetime
import json
import traceback

class TelegramService:
    @staticmethod
    def get_bot_token(admin_id=None):
        try:
            from app.models.global_settings import GlobalSettings
            settings = GlobalSettings.query.first()
            if settings and settings.telegram_bot_token:
                return settings.telegram_bot_token
        except Exception as e:
            import logging
            logging.error(f"Error fetching Telegram token from GlobalSettings: {e}")
        return None

    @staticmethod
    def set_webhook(admin_id, base_url):
        token = TelegramService.get_bot_token(admin_id)
        if not token:
            return False, "Telegram bot token not configured"
        
        webhook_url = f"{base_url.rstrip('/')}/api/webhooks/telegram/{admin_id}"
        url = f"https://api.telegram.org/bot{token}/setWebhook"
        try:
            res = requests.post(url, json={"url": webhook_url})
            res.raise_for_status()
            return True, "Webhook set successfully"
        except Exception as e:
            return False, str(e)

    @staticmethod
    def send_message(admin_id, chat_id, text, reply_markup=None):
        token = TelegramService.get_bot_token(admin_id)
        if not token:
            return False, "Token not found"

        url = f"https://api.telegram.org/bot{token}/sendMessage"
        payload = {
            "chat_id": chat_id,
            "text": text,
            "parse_mode": "HTML"
        }
        if reply_markup:
            payload["reply_markup"] = reply_markup

        try:
            res = requests.post(url, json=payload)
            res_data = res.json()
            if res.status_code == 200:
                return True, res_data
            else:
                return False, res_data
        except Exception as e:
            return False, str(e)

    @staticmethod
    def handle_webhook(admin_id, data):
        """
        Process incoming messages from Telegram.
        """
        try:
            if "message" in data:
                message = data["message"]
                chat_id = message["chat"]["id"]
                text = message.get("text", "")
                
                # Check for /start <phone> to opt-in
                if text.startswith("/start"):
                    parts = text.split()
                    if len(parts) > 1:
                        phone = parts[1]
                        phone_clean = ''.join(filter(str.isdigit, phone))
                        if not phone_clean:
                            TelegramService.send_message(admin_id, chat_id, "❌ Formato numero non valido. Usa solo numeri.")
                            return
                            
                        # Find customer by checking if normalized phone ends with the same digits
                        customers = Customer.query.filter(
                            Customer.admin_id == admin_id, 
                            Customer.phone.like(f"%{phone_clean[-10:]}%")
                        ).all()
                        
                        customer = None
                        for c in customers:
                            c_phone_clean = ''.join(filter(str.isdigit, c.phone))
                            if c_phone_clean.endswith(phone_clean[-10:]):
                                customer = c
                                break
                                
                        if customer:
                            customer.telegram_chat_id = str(chat_id)
                            customer.telegram_opt_in = True
                            db.session.commit()
                            TelegramService.send_message(admin_id, chat_id, f"✅ Iscrizione alle notifiche Telegram completata con successo per {customer.name}!")
                        else:
                            TelegramService.send_message(admin_id, chat_id, "❌ Numero di telefono non trovato. Contatta il negozio per verificare il numero registrato.")
                    else:
                        TelegramService.send_message(admin_id, chat_id, "Benvenuto! Per ricevere le notifiche usa il link fornito dal negozio.")

            elif "callback_query" in data:
                callback = data["callback_query"]
                chat_id = callback["message"]["chat"]["id"]
                callback_data = callback.get("data", "")
                
                # Format: confirm_123 or cancel_123
                if "_" in callback_data:
                    action, booking_id = callback_data.split("_", 1)
                    booking = Booking.query.filter_by(id=booking_id, admin_id=admin_id).first()
                    
                    if booking:
                        if action == "confirm" and booking.status == "pending":
                            booking.status = "confirmed"
                            db.session.add(BookingStatusLog(booking_id=booking.id, new_status="confirmed", reason="Telegram confirm"))
                            TelegramService.send_message(admin_id, chat_id, "✅ Prenotazione confermata!")
                        elif action == "cancel":
                            booking.status = "cancelled"
                            db.session.add(BookingStatusLog(booking_id=booking.id, new_status="cancelled", reason="Telegram cancel"))
                            TelegramService.send_message(admin_id, chat_id, "❌ Prenotazione annullata.")
                        db.session.commit()
                
                # Answer callback query
                token = TelegramService.get_bot_token(admin_id)
                if token:
                    requests.post(f"https://api.telegram.org/bot{token}/answerCallbackQuery", json={"callback_query_id": callback["id"]})

        except Exception as e:
            current_app.logger.error(f"Error handling Telegram webhook: {e}")
            traceback.print_exc()

    @staticmethod
    def send_template_reminder(booking, template_name=None, message_type='booking_reminder'):
        # For Telegram, we don't have strict templates like WhatsApp. 
        # We generate a formatted message based on booking data.
        customer = booking.customer
        if not customer or not customer.telegram_chat_id or not customer.telegram_opt_in:
            return False, "Customer not opted into Telegram"
            
        services = ", ".join([bs.service.name for bs in booking.booking_services]) if booking.booking_services else "Servizio"
        date_str = booking.datetime.strftime("%d/%m/%Y")
        time_str = booking.datetime.strftime("%H:%M")
        
        # Build message
        if message_type == 'booking_created':
            text = f"🗓 <b>Nuova Prenotazione</b>\nCiao {customer.name}, la tua prenotazione per <b>{services}</b> è stata creata per il {date_str} alle {time_str}."
        elif message_type == 'booking_updated':
            text = f"🔄 <b>Prenotazione Aggiornata</b>\nCiao {customer.name}, la tua prenotazione per <b>{services}</b> è stata spostata al {date_str} alle {time_str}."
        elif message_type == 'booking_cancelled':
            text = f"❌ <b>Prenotazione Annullata</b>\nCiao {customer.name}, la tua prenotazione del {date_str} è stata annullata."
        elif message_type == 'booking_reminder' or message_type == 'batch_reminder':
            text = f"⏰ <b>Promemoria Appuntamento</b>\nCiao {customer.name}, ti ricordiamo il tuo appuntamento per <b>{services}</b> il {date_str} alle {time_str}."
        else:
            text = f"Nuova notifica per la tua prenotazione del {date_str} alle {time_str}."

        # Add inline keyboard for confirm/cancel if needed (e.g. for reminders or created)
        reply_markup = None
        if message_type in ['booking_created', 'booking_reminder']:
            reply_markup = {
                "inline_keyboard": [
                    [
                        {"text": "✅ Conferma", "callback_data": f"confirm_{booking.id}"},
                        {"text": "❌ Disdici", "callback_data": f"cancel_{booking.id}"}
                    ]
                ]
            }

        success, response = TelegramService.send_message(booking.admin_id, customer.telegram_chat_id, text, reply_markup)
        
        # Log communication
        status = 'sent' if success else 'failed'
        log = CommunicationLog(
            customer_id=customer.id,
            booking_id=booking.id,
            direction='outbound',
            message_type=message_type,
            status=status,
            message_body=text,
            error_details=json.dumps(response) if not success else None
        )
        db.session.add(log)
        db.session.commit()
        
        return success, response
