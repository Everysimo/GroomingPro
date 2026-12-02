from app import db
from datetime import datetime

class Customer(db.Model):
    __tablename__ = 'customers'

    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    name = db.Column(db.String(100), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    email = db.Column(db.String(100))
    whatsapp_id = db.Column(db.String(50))
    telegram_chat_id = db.Column(db.String(100))
    telegram_opt_in = db.Column(db.Boolean, default=False)
    preferred_channel = db.Column(db.String(20), nullable=True)
    status = db.Column(db.String(20), default='Active')
    is_deleted = db.Column(db.Boolean, default=False)
    notes = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    __table_args__ = (
        db.UniqueConstraint('admin_id', 'phone', name='unique_customer_phone_per_admin'),
    )

    # Relationships
    animals = db.relationship('Animal', backref='owner', lazy=True)
    # bookings = db.relationship('Booking', backref='customer', lazy=True) # REMOVED: Defined in Booking model with backref

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "phone": self.phone,
            "email": self.email,
            "whatsapp_id": self.whatsapp_id,
            "telegram_chat_id": self.telegram_chat_id,
            "telegram_opt_in": self.telegram_opt_in,
            "preferred_channel": self.preferred_channel,
            "status": self.status,
            "is_deleted": self.is_deleted,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "animals": [animal.to_dict() for animal in self.animals if not animal.is_deleted]
        }
