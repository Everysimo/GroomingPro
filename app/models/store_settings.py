from app import db
from datetime import datetime

class StoreSettings(db.Model):
    __tablename__ = 'store_settings'

    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), unique=True, nullable=False)
    store_name = db.Column(db.String(100))
    store_logo_url = db.Column(db.String(255))
    store_description = db.Column(db.Text)
    store_address = db.Column(db.String(255))
    store_phone = db.Column(db.String(20))
    store_email = db.Column(db.String(100))
    is_whatsapp_enabled = db.Column(db.Boolean, default=True)
    is_telegram_enabled = db.Column(db.Boolean, default=True)
    is_sms_enabled = db.Column(db.Boolean, default=True)
    
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationship
    admin = db.relationship('Admin', back_populates='store_settings')

    def to_dict(self):
        return {
            "id": self.id,
            "admin_id": self.admin_id,
            "store_name": self.store_name,
            "store_logo_url": self.store_logo_url,
            "store_description": self.store_description,
            "store_address": self.store_address,
            "store_phone": self.store_phone,
            "store_email": self.store_email,
            "is_whatsapp_enabled": self.is_whatsapp_enabled,
            "is_telegram_enabled": self.is_telegram_enabled,
            "is_sms_enabled": self.is_sms_enabled,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }
