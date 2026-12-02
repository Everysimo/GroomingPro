from app import db

class Service(db.Model):
    __tablename__ = 'services'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text)
    base_duration_minutes = db.Column(db.Integer, nullable=False)
    base_price = db.Column(db.Numeric(6,2), nullable=False)
    color = db.Column(db.String(7), default='#3B82F6')
    is_active = db.Column(db.Boolean, default=True)
    deleted_at = db.Column(db.DateTime, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "base_duration_minutes": self.base_duration_minutes,
            "base_price": float(self.base_price) if self.base_price else 0.0,
            "color": self.color or '#3B82F6',
            "is_active": self.is_active,
            "deleted_at": self.deleted_at.isoformat() if self.deleted_at else None
        }
