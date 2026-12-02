import logging
from flask import current_app
from app.models.global_settings import GlobalSettings

logger = logging.getLogger(__name__)

class SmsService:
    @staticmethod
    def get_api_key():
        try:
            settings = GlobalSettings.query.first()
            if settings and settings.sms_api_key:
                return settings.sms_api_key
        except Exception as e:
            logger.error(f"Error fetching SMS API key from GlobalSettings: {e}")
        return None

    @staticmethod
    def send_message(to, text):
        api_key = SmsService.get_api_key()
        if not api_key:
            logger.warning("SMS API key not configured. Cannot send SMS.")
            return False, "SMS API key not configured"

        # This is a stub for the actual SMS provider integration.
        # Here we would use the api_key to authenticate with Twilio, MessageBird, etc.
        try:
            logger.info(f"Stub: Sending SMS to {to} via SMS provider. Text: {text}")
            # Simulate success
            return True, {"message": "SMS sent successfully (stub)"}
        except Exception as e:
            logger.error(f"Error sending SMS: {e}")
            return False, str(e)
