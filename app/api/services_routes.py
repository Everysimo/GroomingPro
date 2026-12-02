from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app import db
from app.models.service import Service
from datetime import datetime

bp = Blueprint('services', __name__)

@bp.route("", methods=["GET"])
@jwt_required()
def get_services():
    current_user_id = get_jwt_identity()
    # Filter only non-deleted and belonging to current admin
    query = Service.query.filter(
        Service.admin_id == current_user_id,
        Service.deleted_at == None
    )
    
    # Optional filter for active only (default: return all non-deleted)
    only_active = request.args.get('active')
    if only_active and only_active.lower() == 'true':
        query = query.filter(Service.is_active == True)
        
    services = query.order_by(Service.name).all()
    return jsonify([s.to_dict() for s in services])

@bp.route("", methods=["POST"])
@jwt_required()
def create_service():
    try:
        current_user_id = get_jwt_identity()
        data = request.get_json()
        
        # Validation
        if not data.get('name'):
            return jsonify({"error": "Il nome è obbligatorio"}), 400
        if not data.get('base_duration_minutes'):
            return jsonify({"error": "La durata è obbligatoria"}), 400
        if data.get('base_price') is None:
            return jsonify({"error": "Il prezzo è obbligatorio"}), 400

        # Check duplicate name (only among non-deleted for this admin)
        existing = Service.query.filter(
            Service.admin_id == current_user_id,
            Service.name == data['name'],
            Service.deleted_at == None
        ).first()
        
        if existing:
            return jsonify({"error": "Esiste già un servizio con questo nome"}), 400

        new_service = Service(
            admin_id=current_user_id,
            name=data['name'],
            description=data.get('description'),
            base_duration_minutes=int(data['base_duration_minutes']),
            base_price=float(data['base_price']),
            color=data.get('color', '#3B82F6'),
            is_active=data.get('is_active', True)
        )
        db.session.add(new_service)
        db.session.commit()
        return jsonify(new_service.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        print(f"Error creating service: {e}")
        return jsonify({"error": str(e)}), 400

@bp.route("/<int:id>", methods=["PUT"])
@jwt_required()
def update_service(id):
    try:
        current_user_id = get_jwt_identity()
        service = Service.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
        data = request.get_json()
        
        # Check duplicate name if name is changing
        if 'name' in data and data['name'] != service.name:
            existing = Service.query.filter(
                Service.admin_id == current_user_id,
                Service.name == data['name'],
                Service.deleted_at == None,
                Service.id != id
            ).first()
            if existing:
                return jsonify({"error": "Esiste già un servizio con questo nome"}), 400

        if 'name' in data: service.name = data['name']
        if 'description' in data: service.description = data['description']
        if 'base_duration_minutes' in data: service.base_duration_minutes = int(data['base_duration_minutes'])
        if 'base_price' in data: service.base_price = float(data['base_price'])
        if 'color' in data: service.color = data['color']
        if 'is_active' in data: service.is_active = bool(data['is_active'])
        
        db.session.commit()
        return jsonify(service.to_dict())
    except Exception as e:
        db.session.rollback()
        print(f"Error updating service: {e}")
        return jsonify({"error": str(e)}), 400

@bp.route("/<int:id>", methods=["DELETE"])
@jwt_required()
def delete_service(id):
    current_user_id = get_jwt_identity()
    service = Service.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    try:
        service.deleted_at = datetime.utcnow()
        service.is_active = False # Also deactivate
        db.session.commit()
        return jsonify({"msg": "Servizio eliminato con successo"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400
