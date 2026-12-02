from app import db
from datetime import datetime

class CommunicationLog(db.Model):
    __tablename__ = 'communication_logs'

    id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(db.Integer, db.ForeignKey('customers.id'), nullable=True)
    booking_id = db.Column(db.Integer, db.ForeignKey('bookings.id'), nullable=True)
    direction = db.Column(db.String(10), nullable=False)  # 'inbound' or 'outbound'
    message_type = db.Column(db.String(50), nullable=False) # 'reminder', 'confirmation', 'cancellation', 'unknown'
    status = db.Column(db.String(20), nullable=False, default='sent') # 'sent', 'delivered', 'read', 'failed', 'received'
    message_body = db.Column(db.Text, nullable=True)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)
    external_id = db.Column(db.String(100), nullable=True) # WhatsApp Message ID
    error_details = db.Column(db.Text, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "customer_id": self.customer_id,
            "booking_id": self.booking_id,
            "direction": self.direction,
            "message_type": self.message_type,
            "status": self.status,
            "message_body": self.message_body,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
            "external_id": self.external_id,
            "error_details": self.error_details
        }
