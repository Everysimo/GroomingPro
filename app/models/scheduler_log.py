from app import db
from datetime import datetime

class SchedulerLog(db.Model):
    __tablename__ = 'scheduler_logs'

    id = db.Column(db.Integer, primary_key=True)
    run_date = db.Column(db.Date, unique=True, nullable=False)
    status = db.Column(db.String(20), default='pending')  # pending, running, success, failed
    started_at = db.Column(db.DateTime, default=datetime.utcnow)
    completed_at = db.Column(db.DateTime, nullable=True)
    bookings_processed = db.Column(db.Integer, default=0)
    bookings_errors = db.Column(db.Integer, default=0)
    details = db.Column(db.Text, nullable=True) # JSON or detailed text
    trigger_type = db.Column(db.String(20), default='scheduled') # scheduled, manual

    def __repr__(self):
        return f'<SchedulerLog {self.run_date} - {self.status}>'
