from app import db
from datetime import datetime

class AutoMessageSettings(db.Model):
    __tablename__ = 'auto_message_settings'

    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), primary_key=True)
    service_enabled = db.Column(db.Boolean, nullable=False, default=True)
    quota_total = db.Column(db.Integer, nullable=False, default=50)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            "admin_id": self.admin_id,
            "service_enabled": bool(self.service_enabled),
            "quota_total": int(self.quota_total),
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class AutoMessage(db.Model):
    __tablename__ = 'auto_messages'

    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, index=True)
    title = db.Column(db.String(100))
    content = db.Column(db.Text, nullable=False)
    
    # Existing fields for booking reminders
    offset_minutes = db.Column(db.Integer) # If set, it's a booking reminder
    
    # New fields for scheduled/recurring messages
    message_type = db.Column(db.String(20), default='reminder') # 'reminder', 'scheduled'
    frequency = db.Column(db.String(20)) # 'daily', 'weekly', 'monthly', 'once'
    scheduled_time = db.Column(db.String(5)) # 'HH:MM'
    recipients_type = db.Column(db.String(20)) # 'all', 'manual'
    manual_recipients = db.Column(db.Text) # Comma separated phone numbers
    
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "admin_id": self.admin_id,
            "title": self.title,
            "content": self.content,
            "offset_minutes": self.offset_minutes,
            "message_type": self.message_type or 'reminder',
            "frequency": self.frequency,
            "scheduled_time": self.scheduled_time,
            "recipients_type": self.recipients_type,
            "manual_recipients": self.manual_recipients,
            "is_active": bool(self.is_active),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class AutoMessageSend(db.Model):
    __tablename__ = 'auto_message_sends'

    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False)
    booking_id = db.Column(db.Integer, db.ForeignKey('bookings.id', ondelete='CASCADE'), nullable=False)
    template_id = db.Column(db.Integer, db.ForeignKey('auto_messages.id'))
    content_snapshot = db.Column(db.Text)
    scheduled_at = db.Column(db.DateTime, nullable=False, index=True)
    status = db.Column(db.String(20), nullable=False, default='pending')
    retry_count = db.Column(db.Integer, nullable=False, default=0)
    message_type = db.Column(db.String(50)) # e.g. 'booking_created', 'booking_reminder'
    channel = db.Column(db.String(20), default='whatsapp') # 'whatsapp', 'telegram'
    sent_at = db.Column(db.DateTime)
    failure_reason = db.Column(db.Text)

    booking = db.relationship('Booking', backref='auto_message_sends', lazy=True)

    def to_dict(self):
        recipient_phone = None
        recipient_name = None
        if self.booking and self.booking.customer:
            recipient_phone = self.booking.customer.phone
            recipient_name = self.booking.customer.name.strip() if self.booking.customer.name else "Sconosciuto"

        return {
            "id": self.id,
            "admin_id": self.admin_id,
            "booking_id": self.booking_id,
            "template_id": self.template_id,
            "content_snapshot": self.content_snapshot,
            "scheduled_at": self.scheduled_at.isoformat() if self.scheduled_at else None,
            "status": self.status,
            "retry_count": self.retry_count,
            "message_type": self.message_type,
            "channel": self.channel,
            "sent_at": self.sent_at.isoformat() if self.sent_at else None,
            "failure_reason": self.failure_reason,
            "recipient_phone": recipient_phone,
            "recipient_name": recipient_name,
        }


import json

class AutomationRule(db.Model):
    __tablename__ = 'automation_rules'

    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, index=True)
    trigger_type = db.Column(db.String(50), nullable=False)  # 'booking_created', 'booking_updated', 'booking_cancelled', 'booking_reminder'
    channel = db.Column(db.String(20), default='whatsapp') # 'whatsapp', 'telegram'
    template_name = db.Column(db.String(100), nullable=False)
    trigger_config = db.Column(db.Text)  # JSON field for parameters (e.g., {"offset_minutes": 60})
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    last_run_at = db.Column(db.DateTime)
    last_run_status = db.Column(db.String(20))
    last_run_count = db.Column(db.Integer, default=0)

    def to_dict(self):
        config = {}
        if self.trigger_config:
            try:
                config = json.loads(self.trigger_config)
            except:
                pass
                
        return {
            "id": self.id,
            "admin_id": self.admin_id,
            "trigger_type": self.trigger_type,
            "channel": self.channel,
            "template_name": self.template_name,
            "trigger_config": config,
            "is_active": bool(self.is_active),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "last_run_at": self.last_run_at.isoformat() if self.last_run_at else None,
            "last_run_status": self.last_run_status,
            "last_run_count": self.last_run_count,
        }
