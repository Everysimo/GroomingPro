from app import db

class TimeMatrix(db.Model):
    __tablename__ = 'time_matrix'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey('admins.id'), nullable=False, default=1)
    animal_type_id = db.Column(db.Integer, db.ForeignKey('animal_types.id'), nullable=False)
    size_id = db.Column(db.Integer, db.ForeignKey('sizes.id'), nullable=False)
    coat_type_id = db.Column(db.Integer, db.ForeignKey('coat_types.id'), nullable=False)
    service_id = db.Column(db.Integer, db.ForeignKey('services.id'), nullable=False)
    duration_minutes = db.Column(db.Integer, nullable=False)

    __table_args__ = (
        db.UniqueConstraint('admin_id', 'animal_type_id', 'size_id', 'coat_type_id', 'service_id', name='unique_time_matrix_per_admin'),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "animal_type_id": self.animal_type_id,
            "size_id": self.size_id,
            "coat_type_id": self.coat_type_id,
            "service_id": self.service_id,
            "duration_minutes": self.duration_minutes
        }
