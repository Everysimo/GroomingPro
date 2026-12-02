from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from app import db
from app.models.schedule import WorkingDay, Availability, TimeSlot
from datetime import datetime, date

bp = Blueprint('availability', __name__)

from app.services.availability_service import AvailabilityService

@bp.route("/slots", methods=["GET"])
@jwt_required()
def get_available_slots():
    date_str = request.args.get('date')
    duration = request.args.get('duration', type=int)
    
    if not date_str or not duration:
        return jsonify({"error": "Missing date or duration parameters"}), 400
        
    from flask_jwt_extended import get_jwt_identity
    current_user_id = get_jwt_identity()
    slots = AvailabilityService.get_available_slots(current_user_id, date_str, duration)
    return jsonify(slots)

@bp.route("/standard", methods=["GET"])
@jwt_required()
def get_standard_week():
    try:
        from flask_jwt_extended import get_jwt_identity
        current_user_id = get_jwt_identity()
        
        days = WorkingDay.query.filter_by(admin_id=current_user_id).order_by(WorkingDay.day_of_week).all()
        # Ensure all days exist
        if len(days) < 7:
            # Create missing days
            existing_days = {d.day_of_week for d in days}
            for i in range(7):
                if i not in existing_days:
                    # Default 9-17
                    new_day = WorkingDay(
                        admin_id=current_user_id,
                        day_of_week=i,
                        is_working=(i < 5) # Mon-Fri working by default
                    )
                    db.session.add(new_day)
                    
                    # Add default slot if working
                    if i < 5:
                        slot = TimeSlot(
                            working_day=new_day,
                            start_time=datetime.strptime("09:00", "%H:%M").time(),
                            end_time=datetime.strptime("17:00", "%H:%M").time()
                        )
                        db.session.add(slot)
                        
            db.session.commit()
            days = WorkingDay.query.filter_by(admin_id=current_user_id).order_by(WorkingDay.day_of_week).all()
            
        return jsonify([d.to_dict() for d in days])
    except Exception as e:
        print(f"ERROR in get_standard_week: {e}")
        return jsonify({"error": str(e)}), 500

@bp.route("/standard", methods=["PUT"])
@jwt_required()
def update_standard_week():
    from flask_jwt_extended import get_jwt_identity
    current_user_id = get_jwt_identity()
    
    data = request.get_json()
    # Expects a list of day objects
    for day_data in data:
        day = WorkingDay.query.filter_by(admin_id=current_user_id, day_of_week=day_data['day_of_week']).first()
        if day:
            day.is_working = day_data['is_working']
            
            # Update slots
            # Strategy: Delete existing and recreate
            TimeSlot.query.filter_by(working_day_id=day.id).delete()
            
            if day.is_working and 'time_slots' in day_data:
                for slot_data in day_data['time_slots']:
                    new_slot = TimeSlot(
                        working_day_id=day.id,
                        start_time=datetime.strptime(slot_data['start_time'], "%H:%M").time(),
                        end_time=datetime.strptime(slot_data['end_time'], "%H:%M").time()
                    )
                    db.session.add(new_slot)
    
    db.session.commit()
    return jsonify({"msg": "Standard week updated"})

@bp.route("/specific", methods=["GET"])
@jwt_required()
def get_specific_dates():
    from flask_jwt_extended import get_jwt_identity
    current_user_id = get_jwt_identity()

    # Optional range filter
    start_date = request.args.get('start')
    end_date = request.args.get('end')
    
    query = Availability.query.filter_by(admin_id=current_user_id)
    if start_date:
        query = query.filter(Availability.specific_date >= datetime.strptime(start_date, "%Y-%m-%d").date())
    if end_date:
        query = query.filter(Availability.specific_date <= datetime.strptime(end_date, "%Y-%m-%d").date())
        
    availabilities = query.order_by(Availability.specific_date).all()
    return jsonify([a.to_dict() for a in availabilities])

@bp.route("/specific", methods=["POST"])
@jwt_required()
def add_specific_date():
    try:
        from flask_jwt_extended import get_jwt_identity
        current_user_id = get_jwt_identity()
        
        data = request.get_json()
        print(f"DEBUG: add_specific_date payload: {data}")
        date_str = data.get('specific_date')
        if not date_str:
             return jsonify({"error": "Missing specific_date"}), 400
             
        date_obj = datetime.strptime(date_str, "%Y-%m-%d").date()
        
        avail = Availability.query.filter_by(admin_id=current_user_id, specific_date=date_obj).first()
        if not avail:
            avail = Availability(admin_id=current_user_id, specific_date=date_obj)
            db.session.add(avail)
        
        # Explicitly handle boolean
        avail.is_available = bool(data.get('is_available', True))
        avail.notes = data.get('notes', '')
        
        # Update slots
        # Strategy: Delete existing and recreate
        # Note: We need to flush or commit availability first to ensure it has an ID if it's new
        db.session.flush()
        
        TimeSlot.query.filter_by(availability_id=avail.id).delete()
        
        if avail.is_available and 'time_slots' in data:
            for slot_data in data['time_slots']:
                 new_slot = TimeSlot(
                    availability_id=avail.id,
                    start_time=datetime.strptime(slot_data['start_time'], "%H:%M").time(),
                    end_time=datetime.strptime(slot_data['end_time'], "%H:%M").time()
                )
                 db.session.add(new_slot)
            
        db.session.commit()
        return jsonify(avail.to_dict())
    except Exception as e:
        print(f"ERROR in add_specific_date: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@bp.route("/specific/<date_str>", methods=["DELETE"])
@jwt_required()
def delete_specific_date(date_str):
    from flask_jwt_extended import get_jwt_identity
    current_user_id = get_jwt_identity()
    
    date_obj = datetime.strptime(date_str, "%Y-%m-%d").date()
    avail = Availability.query.filter_by(admin_id=current_user_id, specific_date=date_obj).first()
    if avail:
        db.session.delete(avail)
        db.session.commit()
    return jsonify({"msg": "Deleted"})
