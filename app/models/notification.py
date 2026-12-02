from app import db
from datetime import datetime
import json

class NotificationType:
    NEW_BOOKING = 'new_booking'
    CONFIRMATION = 'confirmation'
    CANCELLATION = 'cancellation'
    MODIFICATION = 'modification'
    REMINDER = 'reminder'
    SPECIAL_REQUEST = 'special_request'
    INFO = 'info'

class Notification(db.Model):
    __tablename__ = 'notifications'

    id = db.Column(db.Integer, primary_key=True)
    # If notifications are system-wide (all admins see them), recipient_id can be null.
    # If targeted, it's set. For now, we'll assume system-wide or targeted.
    recipient_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=True)
    
    booking_id = db.Column(db.Integer, db.ForeignKey('bookings.id'), nullable=True)
    
    # Types: new_booking, confirmation, cancellation, modification, reminder, special_request, info
    type = db.Column(db.String(50), nullable=False)
    
    title = db.Column(db.String(255), nullable=False)
    message = db.Column(db.Text, nullable=False)
    
    is_read = db.Column(db.Boolean, default=False)
    is_archived = db.Column(db.Boolean, default=False)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Link to the relevant resource (e.g., /bookings/123)
    link = db.Column(db.String(255), nullable=True)
    
    # Store extra details as JSON string (e.g., previous status, changes)
    metadata_json = db.Column(db.Text, nullable=True)

    # Relationships
    booking = db.relationship('Booking', backref='notifications', lazy=True)
    recipient = db.relationship('Admin', backref='notifications', lazy=True)

    def to_dict(self):
        return {
            "id": self.id,
            "recipient_id": self.recipient_id,
            "booking_id": self.booking_id,
            "type": self.type,
            "title": self.title,
            "message": self.message,
            "is_read": self.is_read,
            "is_archived": self.is_archived,
            "created_at": self.created_at.isoformat(),
            "link": self.link,
            "metadata": json.loads(self.metadata_json) if self.metadata_json else {}
        }
