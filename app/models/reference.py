from app import db

class Species(db.Model):
    __tablename__ = 'species'
    id = db.Column(db.String(50), primary_key=True)
    title = db.Column(db.String(100), nullable=False)
    base_duration = db.Column(db.Integer, default=15) # Durata base in minuti

    def to_dict(self):
        return {"id": self.id, "title": self.title, "duration": self.base_duration}

class PetSize(db.Model):
    __tablename__ = 'pet_sizes'
    id = db.Column(db.String(50), primary_key=True)
    title = db.Column(db.String(100), nullable=False)
    duration_modifier = db.Column(db.Integer, default=0) # Minuti extra

    def to_dict(self):
        return {"id": self.id, "title": self.title, "duration": self.duration_modifier}

class HairType(db.Model):
    __tablename__ = 'hair_types'
    id = db.Column(db.String(50), primary_key=True)
    title = db.Column(db.String(100), nullable=False)
    duration_modifier = db.Column(db.Integer, default=0) # Minuti extra

    def to_dict(self):
        return {"id": self.id, "title": self.title, "duration": self.duration_modifier}

class ShopSchedule(db.Model):
    __tablename__ = 'shop_schedule'
    day_of_week = db.Column(db.Integer, primary_key=True) # 0=Monday, 6=Sunday
    is_open = db.Column(db.Boolean, default=True)
    open_time = db.Column(db.String(5), default="09:00") # HH:MM
    close_time = db.Column(db.String(5), default="18:00") # HH:MM

