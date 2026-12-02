from app import db
from datetime import datetime
import uuid

class DeletionRequest(db.Model):
    __tablename__ = 'deletion_requests'

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=True)
    user_identifier = db.Column(db.String(100), nullable=False) # Email or Username for audit after deletion
    
    # Status: pending, confirmed, processing, completed, failed
    status = db.Column(db.String(20), default='pending', nullable=False)
    
    request_date = db.Column(db.DateTime, default=datetime.utcnow)
    confirmation_code = db.Column(db.String(6), nullable=True)
    
    # Scope: 'full_account' or specific modules (JSON string if needed, but simple string for now)
    data_scope = db.Column(db.String(50), default='full_account')
    
    completed_at = db.Column(db.DateTime, nullable=True)
    notes = db.Column(db.Text, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "status": self.status,
            "request_date": self.request_date.isoformat() if self.request_date else None,
            "data_scope": self.data_scope,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "notes": self.notes
        }
