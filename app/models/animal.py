from app import db
from datetime import datetime

class AnimalType(db.Model):
    __tablename__ = 'animal_types'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    name = db.Column(db.String(50), nullable=False)
    description = db.Column(db.Text)
    icon = db.Column(db.String(50))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    __table_args__ = (
        db.UniqueConstraint('admin_id', 'name', name='unique_animal_type_per_admin'),
    )

    breeds = db.relationship('Breed', backref='animal_type', lazy=True)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "icon": self.icon,
            "breeds": [b.to_dict() for b in self.breeds]
        }

class Breed(db.Model):
    __tablename__ = 'breeds'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    animal_type_id = db.Column(db.Integer, db.ForeignKey('animal_types.id'), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    characteristics = db.Column(db.Text)

    def to_dict(self):
        return {
            "id": self.id,
            "animal_type_id": self.animal_type_id,
            "name": self.name,
            "characteristics": self.characteristics
        }

class Size(db.Model):
    __tablename__ = 'sizes'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    name = db.Column(db.String(50), nullable=False)
    min_weight_kg = db.Column(db.Numeric(5,2))

    __table_args__ = (
        db.UniqueConstraint('admin_id', 'name', name='unique_size_per_admin'),
    )
    max_weight_kg = db.Column(db.Numeric(5,2))
    price_multiplier = db.Column(db.Numeric(3,2), default=1.0)
    estimated_price = db.Column(db.Numeric(6, 2), default=0.0)
    estimated_cost = db.Column(db.Numeric(6, 2), default=0.0)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "min_weight_kg": float(self.min_weight_kg) if self.min_weight_kg else None,
            "max_weight_kg": float(self.max_weight_kg) if self.max_weight_kg else None,
            "price_multiplier": float(self.price_multiplier) if self.price_multiplier else 1.0,
            "estimated_price": float(self.estimated_price) if self.estimated_price else 0.0,
            "estimated_cost": float(self.estimated_cost) if self.estimated_cost else 0.0
        }

class CoatType(db.Model):
    __tablename__ = 'coat_types'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    name = db.Column(db.String(50), nullable=False)
    description = db.Column(db.Text)

    __table_args__ = (
        db.UniqueConstraint('admin_id', 'name', name='unique_coat_type_per_admin'),
    )
    time_multiplier = db.Column(db.Numeric(3,2), default=1.0)
    estimated_price = db.Column(db.Numeric(6, 2), default=0.0)
    estimated_cost = db.Column(db.Numeric(6, 2), default=0.0)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "time_multiplier": float(self.time_multiplier) if self.time_multiplier else 1.0,
            "estimated_price": float(self.estimated_price) if self.estimated_price else 0.0,
            "estimated_cost": float(self.estimated_cost) if self.estimated_cost else 0.0
        }

class Animal(db.Model):
    __tablename__ = 'animals'
    id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(db.Integer, db.ForeignKey('customers.id'), nullable=False)
    animal_type_id = db.Column(db.Integer, db.ForeignKey('animal_types.id'), nullable=False)
    breed_id = db.Column(db.Integer, db.ForeignKey('breeds.id'))
    size_id = db.Column(db.Integer, db.ForeignKey('sizes.id'), nullable=False)
    coat_type_id = db.Column(db.Integer, db.ForeignKey('coat_types.id'), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    birth_date = db.Column(db.Date)
    notes = db.Column(db.Text)
    photo_url = db.Column(db.String(255))
    is_active = db.Column(db.Boolean, default=True)
    is_deleted = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # Relationships for easy access
    animal_type = db.relationship('AnimalType')
    breed = db.relationship('Breed')
    size = db.relationship('Size')
    coat_type = db.relationship('CoatType')

    def to_dict(self):
        return {
            "id": self.id,
            "customer_id": self.customer_id,
            "name": self.name,
            "type": self.animal_type.name if self.animal_type else "Unknown",
            "breed": self.breed.name if self.breed else None,
            "size": self.size.name if self.size else "Unknown",
            "coat_type": self.coat_type.name if self.coat_type else "Unknown",
            "birth_date": self.birth_date.isoformat() if self.birth_date else None,
            "notes": self.notes,
            "photo_url": self.photo_url,
            "is_active": self.is_active,
            "is_deleted": self.is_deleted
        }
