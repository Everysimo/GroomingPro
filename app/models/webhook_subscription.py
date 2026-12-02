from app import db
from datetime import datetime

class WebhookSubscription(db.Model):
    __tablename__ = 'webhook_subscriptions'

    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    event_type = db.Column(db.String(50), nullable=False)  # e.g., 'booking.cancelled'
    url = db.Column(db.String(255), nullable=False)
    secret_token = db.Column(db.String(100), nullable=True) # Optional for verification
    description = db.Column(db.String(255), nullable=True)
    is_active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "event_type": self.event_type,
            "url": self.url,
            "description": self.description,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat()
        }
