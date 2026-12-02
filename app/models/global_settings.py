from app import db
from datetime import datetime

class GlobalSettings(db.Model):
    __tablename__ = 'global_settings'

    id = db.Column(db.Integer, primary_key=True)
    whatsapp_phone_number_id = db.Column(db.String(50))
    whatsapp_business_account_id = db.Column(db.String(50))
    whatsapp_access_token = db.Column(db.Text)
    telegram_bot_token = db.Column(db.String(100))
    telegram_bot_username = db.Column(db.String(100))
    sms_api_key = db.Column(db.String(100))
    
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "whatsapp_phone_number_id": self.whatsapp_phone_number_id,
            "whatsapp_business_account_id": self.whatsapp_business_account_id,
            "telegram_bot_username": self.telegram_bot_username,
            "whatsapp_configured": bool(self.whatsapp_access_token and self.whatsapp_phone_number_id),
            "telegram_configured": bool(self.telegram_bot_token),
            "sms_configured": bool(self.sms_api_key),
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }
