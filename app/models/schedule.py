from app import db

class TimeSlot(db.Model):
    __tablename__ = 'time_slots'
    id = db.Column(db.Integer, primary_key=True)
    working_day_id = db.Column(db.Integer, db.ForeignKey('working_days.id'), nullable=True)
    availability_id = db.Column(db.Integer, db.ForeignKey('availabilities.id'), nullable=True)
    start_time = db.Column(db.Time, nullable=False)
    end_time = db.Column(db.Time, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "start_time": self.start_time.strftime("%H:%M"),
            "end_time": self.end_time.strftime("%H:%M")
        }

class WorkingDay(db.Model):
    __tablename__ = 'working_days'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    day_of_week = db.Column(db.Integer, nullable=False) # 0=Monday, 6=Sunday
    is_working = db.Column(db.Boolean, default=True)

    __table_args__ = (
        db.UniqueConstraint('admin_id', 'day_of_week', name='unique_working_day_per_admin'),
    )
    
    # Relationship to slots
    time_slots = db.relationship('TimeSlot', backref='working_day', cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "day_of_week": self.day_of_week,
            "is_working": self.is_working,
            "time_slots": [slot.to_dict() for slot in self.time_slots]
        }

class Availability(db.Model):
    __tablename__ = 'availabilities'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    specific_date = db.Column(db.Date, nullable=False)
    is_available = db.Column(db.Boolean, default=True)

    __table_args__ = (
        db.UniqueConstraint('admin_id', 'specific_date', name='unique_availability_per_admin'),
    )
    
    notes = db.Column(db.Text)
    
    # Relationship to slots
    time_slots = db.relationship('TimeSlot', backref='availability', cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "specific_date": self.specific_date.isoformat(),
            "is_available": self.is_available,
            "notes": self.notes,
            "time_slots": [slot.to_dict() for slot in self.time_slots]
        }
