from app import db
from datetime import datetime as dt

class Booking(db.Model):
    __tablename__ = 'bookings'

    id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(db.Integer, db.ForeignKey('customers.id'), nullable=False)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'))
    datetime = db.Column(db.DateTime, nullable=False)
    status = db.Column(db.String(20), default='pending')
    notes = db.Column(db.Text)
    total_price = db.Column(db.Numeric(8,2))
    created_at = db.Column(db.DateTime, default=dt.utcnow)
    updated_at = db.Column(db.DateTime, default=dt.utcnow, onupdate=dt.utcnow)

    # Relationships
    customer = db.relationship('Customer', backref='bookings', lazy=True)
    admin = db.relationship('Admin', backref='bookings', lazy=True)
    booking_animals = db.relationship('BookingAnimal', backref='booking', lazy=True, cascade="all, delete-orphan")
    booking_services = db.relationship('BookingService', backref='booking', lazy=True, cascade="all, delete-orphan")
    status_logs = db.relationship('BookingStatusLog', backref='booking', lazy=True, cascade="all, delete-orphan")

    @property
    def duration_minutes(self):
        total = sum(s.duration_minutes for s in self.booking_services)
        if total == 0:
             total = sum(a.duration_minutes for a in self.booking_animals)
        return total

    def to_dict(self):
        return {
            "id": self.id,
            "customer_id": self.customer_id,
            "admin_id": self.admin_id,
            "datetime": self.datetime.isoformat(),
            "status": self.status,
            "notes": self.notes,
            "total_price": float(self.total_price) if self.total_price else 0.0,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "animals": [ba.to_dict() for ba in self.booking_animals],
            "services": [bs.to_dict() for bs in self.booking_services],
            "duration_minutes": self.duration_minutes
        }

class BookingAnimal(db.Model):
    __tablename__ = 'booking_animals'
    id = db.Column(db.Integer, primary_key=True)
    booking_id = db.Column(db.Integer, db.ForeignKey('bookings.id'), nullable=False)
    animal_id = db.Column(db.Integer, db.ForeignKey('animals.id'), nullable=False)
    duration_minutes = db.Column(db.Integer, nullable=False)
    price = db.Column(db.Numeric(6,2), nullable=False)

    animal = db.relationship('Animal')

    def to_dict(self):
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "animal_id": self.animal_id,
            "animal_name": self.animal.name if self.animal else None,
            "animal_species": self.animal.animal_type.name if self.animal and self.animal.animal_type else None,
            "animal_breed": self.animal.breed.name if self.animal and self.animal.breed else None,
            "duration_minutes": self.duration_minutes,
            "price": float(self.price) if self.price else 0.0
        }

class BookingStatusLog(db.Model):
    __tablename__ = 'booking_status_logs'
    id = db.Column(db.Integer, primary_key=True)
    booking_id = db.Column(db.Integer, db.ForeignKey('bookings.id'), nullable=False)
    old_status = db.Column(db.String(20), nullable=True)
    new_status = db.Column(db.String(20), nullable=False)
    timestamp = db.Column(db.DateTime, default=dt.utcnow)
    user_id = db.Column(db.Integer, nullable=True) # Optional, can link to admin or customer
    reason = db.Column(db.String(255), nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "old_status": self.old_status,
            "new_status": self.new_status,
            "timestamp": self.timestamp.isoformat(),
            "user_id": self.user_id,
            "reason": self.reason
        }

class BookingService(db.Model):
    __tablename__ = 'booking_services'
    id = db.Column(db.Integer, primary_key=True)
    booking_id = db.Column(db.Integer, db.ForeignKey('bookings.id'), nullable=False)
    service_id = db.Column(db.Integer, db.ForeignKey('services.id'), nullable=False)
    animal_id = db.Column(db.Integer, db.ForeignKey('animals.id'), nullable=False)
    duration_minutes = db.Column(db.Integer, nullable=False)
    price = db.Column(db.Numeric(6,2), nullable=False)

    service = db.relationship('Service')
    animal = db.relationship('Animal')

    def to_dict(self):
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "service_id": self.service_id,
            "service_name": self.service.name if self.service else None,
            "service_color": self.service.color if self.service else '#3B82F6',
            "animal_id": self.animal_id,
            "animal_name": self.animal.name if self.animal else None,
            "duration_minutes": self.duration_minutes,
            "price": float(self.price) if self.price else 0.0
        }
