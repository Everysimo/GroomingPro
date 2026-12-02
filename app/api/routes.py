from flask import Blueprint, request, Response, jsonify, send_from_directory, current_app
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from werkzeug.utils import secure_filename
from sqlalchemy import or_
import uuid
from app import db, socketio
import os
from app.utils.security import SecurityManager
from app.services.booking_service import BookingService as BookingStatusService
from app.services.flow_service import FlowService
from app.models.admin import Admin
from app.models.booking import Booking, BookingAnimal, BookingService, BookingStatusLog
from app.models.customer import Customer
from app.models.animal import Animal, AnimalType, Size, CoatType
from app.models.time_matrix import TimeMatrix
from app.models.service import Service
from app.services.availability_service import AvailabilityService
from app.services.whatsapp_service import WhatsAppService
from app.services.webhook_service import WebhookService
from app.services.notification_service import NotificationService, NotificationType
from app.models.auto_messages import AutoMessageSend
import json
import traceback
from datetime import datetime
import requests

bp = Blueprint('api', __name__)

# --- AUTH ---
@bp.route("/auth/login", methods=["POST"])
def login():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"msg": "Missing JSON body"}), 400
            
        username = data.get("username")
        password = data.get("password")

        if username:
            username = username.strip()

        print(f"DEBUG: Login attempt for username/email: {username}")
        
        # Allow login with either username or email
        admin = Admin.query.filter(or_(Admin.username == username, Admin.email == username)).first()
        
        if not admin:
            print(f"DEBUG: User/Email {username} not found in database")
        else:
            print(f"DEBUG: User found: {admin.username} (ID: {admin.id})")
            
        if admin and admin.check_password(password):
            print("DEBUG: Password check successful")
            access_token = create_access_token(identity=str(admin.id))
            admin.last_login = datetime.utcnow()
            db.session.commit()
            return jsonify(access_token=access_token, user=admin.to_dict())
        
        print("DEBUG: Password check failed or user not found")
        if admin:
            # Debug why password failed
            # DO NOT LOG REAL PASSWORDS IN PRODUCTION
            from werkzeug.security import check_password_hash
            is_valid = check_password_hash(admin.password_hash, password)
            print(f"DEBUG: Manual check_password_hash result: {is_valid}")
            print(f"DEBUG: Stored hash: {admin.password_hash}")
            
        return jsonify({"msg": "Bad username or password"}), 401
    except Exception as e:
        print(f"LOGIN ERROR: {str(e)}")
        traceback.print_exc()
        return jsonify({"error": str(e), "trace": traceback.format_exc()}), 500

@bp.route("/auth/me", methods=["GET"])
@jwt_required()
def get_me():
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    return jsonify(admin.to_dict())

# --- ADMIN BOOKINGS ---
@bp.route("/admin/debug/queue", methods=["GET"])
@jwt_required()
def get_queue_status():
    pending = AutoMessageSend.query.filter_by(status='pending').all()
    failed = AutoMessageSend.query.filter_by(status='failed').limit(10).all()
    return jsonify({
        "pending_count": len(pending),
        "pending": [m.to_dict() for m in pending],
        "failed_recent": [m.to_dict() for m in failed]
    })

@bp.route("/admin/debug/process-queue", methods=["POST"])
@jwt_required()
def manual_process_queue():
    try:
        WhatsAppService.process_queue()
        return jsonify({"msg": "Queue processed"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@bp.route("/admin/debug/test-notification", methods=["POST"])
@jwt_required()
def test_notification():
    try:
        NotificationService.create_notification(
            type=NotificationType.INFO,
            title="Test Notifica",
            message="Questa è una notifica di test inviata manualmente.",
            recipient_id=get_jwt_identity(),
            link="/settings"
        )
        return jsonify({"msg": "Notification sent"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@bp.route("/admin/bookings", methods=["GET"])
@jwt_required()
def get_bookings():
    try:
        print("DEBUG: Accessing get_bookings")
        print(f"DEBUG: Headers: {request.headers}")
        print(f"DEBUG: Args: {request.args}")
        
        current_user_id = get_jwt_identity()
        date_from = request.args.get("from")
        date_to = request.args.get("to")
        search_query = request.args.get("search")
        
        query = Booking.query.filter(Booking.admin_id == current_user_id).join(Customer)

        if search_query:
            print(f"DEBUG: Searching for '{search_query}'")
            search_pattern = f"%{search_query}%"
            # Join with animals to search by animal name too
            query = query.outerjoin(BookingAnimal).outerjoin(Animal)
            
            query = query.filter(
                or_(
                    Customer.name.ilike(search_pattern),
                    Customer.phone.ilike(search_pattern),
                    Animal.name.ilike(search_pattern)
                )
            ).distinct() # Avoid duplicates if multiple animals match
        else:
            # Apply date filters only if not searching (or maybe apply both?)
            # Usually search overrides date range unless specified
            if date_from:
                print(f"DEBUG: Filtering from {date_from}")
                query = query.filter(Booking.datetime >= datetime.strptime(date_from, "%Y-%m-%d"))
            if date_to:
                print(f"DEBUG: Filtering to {date_to}")
                query = query.filter(Booking.datetime <= datetime.strptime(date_to, "%Y-%m-%d"))
            
        bookings = query.order_by(Booking.datetime.desc()).all()
        print(f"DEBUG: Found {len(bookings)} bookings")
        
        # Enrich with customer name and animal details
        result = []
        for b in bookings:
            b_dict = b.to_dict()
            if b.customer:
                b_dict['customer_name'] = b.customer.name
                b_dict['customer_phone'] = b.customer.phone
            else:
                b_dict['customer_name'] = "Unknown"
                b_dict['customer_phone'] = "Unknown"
            result.append(b_dict)
            
        return jsonify(result)
    except Exception as e:
        print(f"ERROR in get_bookings: {e}")
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@bp.route("/admin/bookings", methods=["POST"])
@jwt_required()
def create_booking():
    data = request.get_json()
    current_user_id = get_jwt_identity()
    try:
        # 1. Handle Customer
        customer_id = data.get('customer_id')
        if not customer_id:
            # Create new customer
            new_customer_data = data.get('new_customer')
            if not new_customer_data:
                return jsonify({"error": "Customer ID or new customer data required"}), 400
            
            customer = Customer(
                admin_id=current_user_id,
                name=new_customer_data['name'],
                phone=new_customer_data['phone'],
                email=new_customer_data.get('email'),
                whatsapp_id=new_customer_data.get('whatsapp_id'),
                preferred_channel=new_customer_data.get('preferred_channel'),
                status='Active',
                notes=new_customer_data.get('notes')
            )
            db.session.add(customer)
            db.session.flush() # Get ID
            customer_id = customer.id
        else:
            # Verify customer ownership
            cust = Customer.query.filter_by(id=customer_id, admin_id=current_user_id).first()
            if not cust:
                return jsonify({"error": "Customer not found or access denied"}), 404
        
        # 2. Handle Animal
        animal_id = data.get('animal_id')
        if not animal_id:
            # Create new animal
            new_animal_data = data.get('new_animal')
            if new_animal_data:
                animal = Animal(
                    customer_id=customer_id,
                    name=new_animal_data['name'],
                    animal_type_id=new_animal_data['animal_type_id'],
                    breed_id=new_animal_data.get('breed_id') or None, # Fix empty string
                    size_id=new_animal_data['size_id'],
                    coat_type_id=new_animal_data['coat_type_id'],
                    notes=new_animal_data.get('notes'),
                    is_active=True
                )
                db.session.add(animal)
                db.session.flush()
                animal_id = animal.id
        
        # 3. Create Booking
        date_str = data.get('date') # YYYY-MM-DD
        time_str = data.get('time') # HH:MM
        if not date_str or not time_str:
             return jsonify({"error": "Date and time required"}), 400
             
        booking_dt = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M")
        
        booking = Booking(
            customer_id=customer_id,
            admin_id=get_jwt_identity(), # Current logged in admin
            datetime=booking_dt,
            status='pending',
            notes=data.get('notes'),
            total_price=data.get('price', 0.0)
        )
        db.session.add(booking)
        db.session.flush()
        
        # 4. Add Services/Animals to booking
        service_ids = data.get('service_ids', [])
        duration = int(data.get('duration', 60))
        price = float(data.get('price', 0.0))
        
        if animal_id:
            # Create BookingAnimal (Summary for the animal)
            ba = BookingAnimal(
                booking_id=booking.id,
                animal_id=animal_id,
                duration_minutes=duration,
                price=price
            )
            db.session.add(ba)
            
            # Create BookingService entries
            if service_ids:
                # If manual duration is different from sum of services, we need to adjust
                temp_services = []
                for s_id in service_ids:
                    service = Service.query.get(s_id)
                    if service:
                        temp_services.append(service)
                
                running_duration = 0
                for i, service in enumerate(temp_services):
                    this_duration = service.base_duration_minutes
                    
                    # If we want to force the total to match 'duration':
                    if i == len(temp_services) - 1:
                        # Ensure we don't go negative if manual duration is super short
                        rem_duration = duration - running_duration
                        this_duration = max(rem_duration, 15) 
                    
                    bs = BookingService(
                        booking_id=booking.id,
                        service_id=service.id,
                        animal_id=animal_id,
                        duration_minutes=this_duration,
                        price=service.base_price
                    )
                    db.session.add(bs)
                    running_duration += this_duration
            
        # 4. Commit Booking Transaction First
        try:
            db.session.commit()
            print(f"Booking {booking.id} committed successfully.")
        except Exception as e:
            db.session.rollback()
            print(f"Database commit error: {e}")
            return jsonify({"error": "Failed to save booking"}), 500

        # 5. Post-Commit Actions (Notifications & Async Tasks)
        # These are "best effort" - if they fail, the booking is still saved.
        
        # Notifica WebSocket
        try:
            cust = Customer.query.get(customer_id)
            NotificationService.create_notification(
                type=NotificationType.NEW_BOOKING,
                title="Nuova Prenotazione Manuale",
                message=f"Nuova prenotazione manuale da {cust.name}",
                booking_id=booking.id,
                link=f"/bookings/{booking.id}",
                metadata={"source": "manual_admin"}
            )
        except Exception as e:
            print(f"⚠️ Errore invio notifica WebSocket: {e}")

        # Invio Messaggio WhatsApp di Conferma (via Queue)
        try:
            queued = WhatsAppService.queue_message(booking, 'booking_created')
            WhatsAppService.schedule_future_reminders(booking) # Pre-queue reminders
            if queued:
                print(f"WhatsApp confirmation queued for booking {booking.id}")
            else:
                print(f"WhatsApp confirmation NOT queued for booking {booking.id} (Check logs)")
        except Exception as e:
            print(f"⚠️ Errore queuing WhatsApp conferma: {e}")
            
        return jsonify(booking.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        print(f"ERROR in create_booking: {e}")
        traceback.print_exc()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/bookings/<int:id>", methods=["PATCH", "PUT"])
@jwt_required()
def update_booking(id):
    current_user_id = get_jwt_identity()
    booking = Booking.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    data = request.get_json()
    
    # Validation: flow_token (Mandatory for Updates)
    flow_token = data.get('flow_token')
    if not flow_token:
        # Check if this is a legacy call or if we want to be strict.
        # User requirement: "validazione obbligatoria... in tutte le operazioni"
        return jsonify({"error": f"flowToken mancante o non conforme al formato booking_{id}"}), 400
        
    expected_token = f"booking_{id}"
    if flow_token != expected_token:
        return jsonify({"error": f"flowToken mancante o non conforme al formato {expected_token}"}), 400
    
    try:
        # Track if we need to send an update message
        should_send_update = False
        
        # 1. Update Basic Fields
        if 'date' in data and 'time' in data:
            booking.datetime = datetime.strptime(f"{data['date']} {data['time']}", "%Y-%m-%d %H:%M")
            should_send_update = True
        elif 'date' in data:
            # Keep existing time
            current_time = booking.datetime.time()
            new_date = datetime.strptime(data['date'], "%Y-%m-%d").date()
            booking.datetime = datetime.combine(new_date, current_time)
            should_send_update = True
        elif 'time' in data:
            # Keep existing date
            current_date = booking.datetime.date()
            new_time = datetime.strptime(data['time'], "%H:%M").time()
            booking.datetime = datetime.combine(current_date, new_time)
            should_send_update = True
            
        if 'notes' in data:
            booking.notes = data['notes']
        if 'status' in data and data['status'] != booking.status:
            # Delegate status update logic to BookingService
            BookingStatusService.update_status(
                booking=booking,
                new_status=data['status'],
                user_id=get_jwt_identity(),
                reason=data.get('reason', 'Manual update via API'),
                notify_whatsapp=True
            )

        if 'price' in data:
            booking.total_price = float(data['price'])
            
        # 2. Handle Duration / Services Update
        # If 'service_ids' is present, we are likely doing a full edit from the form
        if 'service_ids' in data:
            should_send_update = True
            # Remove existing services
            BookingService.query.filter_by(booking_id=booking.id).delete()
            
            # We need an animal ID. Use the existing one or updated one.
            # For simplicity, assume single animal per booking for now (as per create logic)
            # Try to get from data or existing
            animal_id = data.get('animal_id')
            if not animal_id:
                # Find existing animal from BookingAnimals
                existing_ba = BookingAnimal.query.filter_by(booking_id=booking.id).first()
                if existing_ba:
                    animal_id = existing_ba.animal_id
            
            if animal_id:
                # Update BookingAnimal if exists, or create
                ba = BookingAnimal.query.filter_by(booking_id=booking.id, animal_id=animal_id).first()
                target_duration = int(data.get('duration_minutes', data.get('duration', 60)))
                
                if ba:
                    ba.duration_minutes = target_duration
                else:
                    ba = BookingAnimal(booking_id=booking.id, animal_id=animal_id, duration_minutes=target_duration, price=0)
                    db.session.add(ba)

                # Add new services
                service_ids = data.get('service_ids', [])
                temp_services = []
                for s_id in service_ids:
                    service = Service.query.get(s_id)
                    if service:
                        temp_services.append(service)
                
                running_duration = 0
                for i, service in enumerate(temp_services):
                    this_duration = service.base_duration_minutes
                    # Adjust last service to match total target duration
                    if i == len(temp_services) - 1:
                         rem_duration = target_duration - running_duration
                         this_duration = max(rem_duration, 15)
                    
                    bs = BookingService(
                        booking_id=booking.id,
                        service_id=service.id,
                        animal_id=animal_id,
                        duration_minutes=this_duration,
                        price=service.base_price
                    )
                    db.session.add(bs)
                    running_duration += this_duration

        # 3. Handle simple Duration Update (e.g. Resize from Calendar)
        elif 'duration_minutes' in data:
            should_send_update = True
            new_duration = int(data['duration_minutes'])
            
            # Update BookingAnimal(s)
            booking_animals = BookingAnimal.query.filter_by(booking_id=booking.id).all()
            for ba in booking_animals:
                ba.duration_minutes = new_duration # Set all to new duration (usually just 1)
                
            # Update BookingService(s) - Adjust the last one to fit new total
            services = BookingService.query.filter_by(booking_id=booking.id).all()
            if services:
                # Calculate duration of all EXCEPT the last one
                other_duration = sum(s.duration_minutes for s in services[:-1])
                # Set last one
                remaining = new_duration - other_duration
                services[-1].duration_minutes = max(remaining, 15) # Minimum 15 mins
        
        # 4. Handle simple Date/Time Move (e.g. Drag & Drop)
        # Note: Date/Time updates are handled by block 1
        
        db.session.commit()
        
        # Send Update Message if triggered
        if should_send_update and booking.status != 'cancelled':
             try:
                 WhatsAppService.queue_message(booking, 'booking_updated')
                 WhatsAppService.schedule_future_reminders(booking)
             except Exception as e:
                 print(f"Error queuing update template: {e}")

        # Notify
        try:
            NotificationService.create_notification(
                type=NotificationType.MODIFICATION,
                title="Prenotazione Modificata",
                message=f"La prenotazione di {booking.customer.name if booking.customer else 'Cliente'} è stata modificata",
                booking_id=booking.id,
                link=f"/bookings/{booking.id}",
                metadata={"changes": "Details updated via admin panel"}
            )
        except Exception as e:
            print(f"Error sending notification: {e}")
        
        return jsonify(booking.to_dict())
        
    except Exception as e:
        db.session.rollback()
        print(f"ERROR in update_booking: {e}")
        traceback.print_exc()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/bookings/<int:id>/status", methods=["PATCH"])
@jwt_required()
def update_booking_status(id):
    current_user_id = get_jwt_identity()
    booking = Booking.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    data = request.get_json()
    new_status = data.get('status')
    flow_token = data.get('flow_token')
    
    # Validation: flow_token
    if not flow_token:
        return jsonify({"error": f"flowToken mancante o non conforme al formato booking_{id}"}), 400
        
    expected_token = f"booking_{id}"
    if flow_token != expected_token:
        return jsonify({"error": f"flowToken mancante o non conforme al formato {expected_token}"}), 400
    
    if not new_status:
        return jsonify({"error": "Status is required"}), 400
        
    valid_statuses = ['pending', 'confirmed', 'cancelled', 'completed']
    if new_status not in valid_statuses:
        return jsonify({"error": f"Invalid status. Must be one of {valid_statuses}"}), 400

    if booking.status == new_status:
         return jsonify(booking.to_dict())

    try:
        updated = BookingStatusService.update_status(
            booking=booking,
            new_status=new_status,
            user_id=get_jwt_identity(),
            reason=data.get('reason', 'Status update via specific endpoint'),
            notify_whatsapp=True
        )
        
        if updated:
            db.session.commit()
        
        return jsonify(booking.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/bookings/<int:id>/history", methods=["GET"])
@jwt_required()
def get_booking_history(id):
    current_user_id = get_jwt_identity()
    booking = Booking.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    logs = BookingStatusLog.query.filter_by(booking_id=id).order_by(BookingStatusLog.timestamp.desc()).all()
    return jsonify([log.to_dict() for log in logs])

@bp.route("/admin/bookings/<int:id>/resend-confirmation", methods=["POST"])
@jwt_required()
def resend_booking_confirmation(id):
    current_user_id = get_jwt_identity()
    booking = Booking.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    try:
        data = request.get_json() or {}
        flow_token = data.get('flow_token')
        
        if not flow_token:
            return jsonify({"error": f"flowToken mancante o non conforme al formato booking_{id}"}), 400
            
        expected_token = f"booking_{id}"
        if flow_token != expected_token:
            return jsonify({"error": f"flowToken mancante o non conforme al formato {expected_token}"}), 400
        
        if WhatsAppService.queue_message(booking, 'booking_created'):
             return jsonify({"msg": "Conferma accodata per l'invio"})
        else:
             return jsonify({"error": "Impossibile accodare il messaggio (servizio disabilitato o errore)"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/bookings/<int:id>/send-reminder", methods=["POST"])
@jwt_required()
def send_booking_reminder(id):
    """
    Invia manualmente il template di promemoria (booking_reminder) per una specifica prenotazione.
    Supporta opzionalmente un nome template specifico nel body.
    Requires 'flow_token' parameter for validation.
    """
    current_user_id = get_jwt_identity()
    booking = Booking.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    try:
        data = request.get_json() or {}
        template_name = data.get('template_name')
        flow_token = data.get('flow_token')
        
        # Validation
        if not flow_token:
            return jsonify({"error": f"flowToken mancante o non conforme al formato booking_{id}"}), 400
            
        expected_token = f"booking_{id}"
        if flow_token != expected_token:
            return jsonify({"error": f"flowToken mancante o non conforme al formato {expected_token}"}), 400
        
        message_type = 'booking_reminder'
        if template_name == 'booking_reminder_flow':
            message_type = 'booking_reminder_flow'
            
        # Utilizza la coda per l'invio del promemoria
        if WhatsAppService.queue_message(booking, message_type):
             return jsonify({"msg": f"Promemoria ({message_type}) accodato per l'invio"})
        else:
             return jsonify({"error": "Impossibile accodare il promemoria (servizio disabilitato o errore)"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# --- ADMIN CUSTOMERS ---
@bp.route("/admin/customers", methods=["GET"])
@jwt_required()
def get_customers():
    # Filtra solo i clienti non eliminati e appartenenti all'admin
    current_user_id = get_jwt_identity()
    customers = Customer.query.filter_by(admin_id=current_user_id, is_deleted=False).all()
    result = []
    for c in customers:
        c_dict = c.to_dict()
        # Compute last visit
        last_booking = Booking.query.filter_by(customer_id=c.id).order_by(Booking.datetime.desc()).first()
        c_dict['last_visit'] = last_booking.datetime.isoformat() if last_booking else None
        
        # Add animal types for filtering if needed (or just rely on animals list)
        # animals list is already in to_dict()
        
        result.append(c_dict)
    return jsonify(result)

# --- CRUD CUSTOMERS ---
@bp.route("/admin/customers", methods=["POST"])
@jwt_required()
def create_customer():
    data = request.get_json()
    try:
        new_customer = Customer(
            admin_id=get_jwt_identity(),
            name=data['name'],
            phone=data['phone'],
            email=data.get('email'),
            whatsapp_id=data.get('whatsapp_id'),
            preferred_channel=data.get('preferred_channel'),
            status=data.get('status', 'Active'),
            notes=data.get('notes')
        )
        db.session.add(new_customer)
        db.session.commit()
        
        # Notify clients
        socketio.emit('new_customer', new_customer.to_dict())
        
        return jsonify(new_customer.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/customers/<int:id>", methods=["PUT"])
@jwt_required()
def update_customer(id):
    current_user_id = get_jwt_identity()
    customer = Customer.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    data = request.get_json()
    try:
        if 'name' in data: customer.name = data['name']
        if 'phone' in data: customer.phone = data['phone']
        if 'email' in data: customer.email = data['email']
        if 'whatsapp_id' in data: customer.whatsapp_id = data['whatsapp_id']
        if 'preferred_channel' in data: customer.preferred_channel = data['preferred_channel']
        if 'status' in data: customer.status = data['status']
        if 'notes' in data: customer.notes = data['notes']
        
        db.session.commit()
        
        # Notify clients
        socketio.emit('customer_updated', customer.to_dict())
        
        return jsonify(customer.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/customers/<int:id>", methods=["DELETE"])
@jwt_required()
def delete_customer(id):
    current_user_id = get_jwt_identity()
    customer = Customer.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    try:
        # Soft delete
        customer.is_deleted = True
        db.session.commit()
        
        # Notify clients
        socketio.emit('customer_deleted', {'id': id})
        
        return jsonify({"msg": "Customer deleted (soft)"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

# --- CRUD ANIMALS ---
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif'}

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

@bp.route("/admin/customers/<int:customer_id>/animals", methods=["POST"])
@jwt_required()
def create_animal(customer_id):
    # Verify customer ownership
    current_user_id = get_jwt_identity()
    Customer.query.filter_by(id=customer_id, admin_id=current_user_id).first_or_404()

    if request.is_json:
        data = request.get_json()
    else:
        data = request.form

    try:
        photo_url = None
        if 'photo' in request.files:
            file = request.files['photo']
            if file and file.filename != '' and allowed_file(file.filename):
                filename = secure_filename(file.filename)
                unique_filename = f"{uuid.uuid4()}_{filename}"
                file.save(os.path.join(current_app.config['UPLOAD_FOLDER'], unique_filename))
                photo_url = f"/static/uploads/{unique_filename}"
        
        # Validazione e conversione dati
        try:
            animal_type_id = int(data.get('animal_type_id'))
            size_id = int(data.get('size_id'))
            coat_type_id = int(data.get('coat_type_id'))
        except (ValueError, TypeError):
            return jsonify({"error": "ID non validi (devono essere numerici)"}), 400

        name = data.get('name')
        if not name:
             return jsonify({"error": "Nome mancante"}), 400

        breed_id = data.get('breed_id')
        if breed_id:
            try:
                breed_id = int(breed_id)
            except (ValueError, TypeError):
                breed_id = None
        else:
            breed_id = None

        birth_date = None
        if data.get('birth_date'):
            try:
                birth_date = datetime.strptime(data.get('birth_date'), "%Y-%m-%d").date()
            except ValueError:
                return jsonify({"error": "Formato data non valido (YYYY-MM-DD)"}), 400

        new_animal = Animal(
            customer_id=customer_id,
            animal_type_id=animal_type_id,
            breed_id=breed_id,
            size_id=size_id,
            coat_type_id=coat_type_id,
            name=name,
            birth_date=birth_date,
            notes=data.get('notes'),
            photo_url=photo_url,
            is_active=str(data.get('is_active', 'true')).lower() == 'true'
        )
        
        db.session.add(new_animal)
        db.session.commit()
        return jsonify(new_animal.to_dict()), 201
    except Exception as e:
        print(e)
        traceback.print_exc()
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/animals/<int:id>", methods=["PUT"])
@jwt_required()
def update_animal(id):
    current_user_id = get_jwt_identity()
    animal = Animal.query.join(Customer).filter(Animal.id==id, Customer.admin_id==current_user_id).first_or_404()
    
    if request.is_json:
        data = request.get_json()
    else:
        data = request.form

    try:
        if 'photo' in request.files:
            file = request.files['photo']
            if file and file.filename != '' and allowed_file(file.filename):
                filename = secure_filename(file.filename)
                unique_filename = f"{uuid.uuid4()}_{filename}"
                file.save(os.path.join(current_app.config['UPLOAD_FOLDER'], unique_filename))
                animal.photo_url = f"/static/uploads/{unique_filename}"

        if 'name' in data: animal.name = data['name']
        if 'animal_type_id' in data: animal.animal_type_id = data['animal_type_id']
        if 'breed_id' in data: animal.breed_id = data['breed_id'] or None
        if 'size_id' in data: animal.size_id = data['size_id']
        if 'coat_type_id' in data: animal.coat_type_id = data['coat_type_id']
        if 'notes' in data: animal.notes = data['notes']
        if 'is_active' in data: 
            animal.is_active = str(data['is_active']).lower() == 'true'
        
        if 'birth_date' in data and data['birth_date']:
            animal.birth_date = datetime.strptime(data['birth_date'], "%Y-%m-%d").date()

        db.session.commit()
        return jsonify(animal.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/animals/<int:id>", methods=["DELETE"])
@jwt_required()
def delete_animal(id):
    current_user_id = get_jwt_identity()
    animal = Animal.query.join(Customer).filter(Animal.id==id, Customer.admin_id==current_user_id).first_or_404()
    try:
        # Soft delete
        animal.is_deleted = True
        db.session.commit()
        return jsonify({"msg": "Animal deleted (soft)"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

# --- ADMIN SETTINGS ---
@bp.route("/admin/settings/animals", methods=["GET"])
@jwt_required()
def get_animal_settings():
    current_user_id = get_jwt_identity()
    types = AnimalType.query.filter_by(admin_id=current_user_id).all()
    sizes = Size.query.filter_by(admin_id=current_user_id).all()
    coats = CoatType.query.filter_by(admin_id=current_user_id).all()
    return jsonify({
        "types": [t.to_dict() for t in types],
        "sizes": [s.to_dict() for s in sizes],
        "coats": [c.to_dict() for c in coats]
    })


# --- CRUD ANIMAL TYPES ---
@bp.route("/admin/settings/animal-types", methods=["POST"])
@jwt_required()
def create_animal_type():
    data = request.get_json()
    try:
        new_type = AnimalType(
            admin_id=get_jwt_identity(),
            name=data['name'],
            description=data.get('description'),
            icon=data.get('icon')
        )
        db.session.add(new_type)
        db.session.commit()
        return jsonify(new_type.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/settings/animal-types/<int:id>", methods=["PUT"])
@jwt_required()
def update_animal_type(id):
    current_user_id = get_jwt_identity()
    animal_type = AnimalType.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    data = request.get_json()
    try:
        if 'name' in data: animal_type.name = data['name']
        if 'description' in data: animal_type.description = data['description']
        if 'icon' in data: animal_type.icon = data['icon']
        db.session.commit()
        return jsonify(animal_type.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/settings/animal-types/<int:id>", methods=["DELETE"])
@jwt_required()
def delete_animal_type(id):
    current_user_id = get_jwt_identity()
    animal_type = AnimalType.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    try:
        db.session.delete(animal_type)
        db.session.commit()
        return jsonify({"msg": "Animal type deleted"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

# --- CRUD SIZES ---
@bp.route("/admin/settings/sizes", methods=["POST"])
@jwt_required()
def create_size():
    data = request.get_json()
    try:
        new_size = Size(
            admin_id=get_jwt_identity(),
            name=data['name'],
            min_weight_kg=data.get('min_weight_kg'),
            max_weight_kg=data.get('max_weight_kg'),
            price_multiplier=data.get('price_multiplier', 1.0),
            estimated_price=data.get('estimated_price', 0.0),
            estimated_cost=data.get('estimated_cost', 0.0)
        )
        db.session.add(new_size)
        db.session.commit()
        return jsonify(new_size.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/settings/sizes/<int:id>", methods=["PUT"])
@jwt_required()
def update_size(id):
    current_user_id = get_jwt_identity()
    size = Size.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    data = request.get_json()
    try:
        if 'name' in data: size.name = data['name']
        if 'min_weight_kg' in data: size.min_weight_kg = data['min_weight_kg']
        if 'max_weight_kg' in data: size.max_weight_kg = data['max_weight_kg']
        if 'price_multiplier' in data: size.price_multiplier = data['price_multiplier']
        if 'estimated_price' in data: size.estimated_price = data['estimated_price']
        if 'estimated_cost' in data: size.estimated_cost = data['estimated_cost']
        db.session.commit()
        return jsonify(size.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/settings/sizes/<int:id>", methods=["DELETE"])
@jwt_required()
def delete_size(id):
    current_user_id = get_jwt_identity()
    size = Size.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    try:
        db.session.delete(size)
        db.session.commit()
        return jsonify({"msg": "Size deleted"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

# --- CRUD COAT TYPES ---
@bp.route("/admin/settings/coat-types", methods=["POST"])
@jwt_required()
def create_coat_type():
    data = request.get_json()
    try:
        new_coat = CoatType(
            admin_id=get_jwt_identity(),
            name=data['name'],
            description=data.get('description'),
            time_multiplier=data.get('time_multiplier', 1.0),
            estimated_price=data.get('estimated_price', 0.0),
            estimated_cost=data.get('estimated_cost', 0.0)
        )
        db.session.add(new_coat)
        db.session.commit()
        return jsonify(new_coat.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/settings/coat-types/<int:id>", methods=["PUT"])
@jwt_required()
def update_coat_type(id):
    current_user_id = get_jwt_identity()
    coat = CoatType.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    data = request.get_json()
    try:
        if 'name' in data: coat.name = data['name']
        if 'description' in data: coat.description = data['description']
        if 'time_multiplier' in data: coat.time_multiplier = data['time_multiplier']
        if 'estimated_price' in data: coat.estimated_price = data['estimated_price']
        if 'estimated_cost' in data: coat.estimated_cost = data['estimated_cost']
        db.session.commit()
        return jsonify(coat.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

@bp.route("/admin/settings/coat-types/<int:id>", methods=["DELETE"])
@jwt_required()
def delete_coat_type(id):
    current_user_id = get_jwt_identity()
    coat = CoatType.query.filter_by(id=id, admin_id=current_user_id).first_or_404()
    try:
        db.session.delete(coat)
        db.session.commit()
        return jsonify({"msg": "Coat type deleted"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

# --- TIME MATRIX ---
@bp.route("/admin/settings/time-matrix", methods=["GET"])
@jwt_required()
def get_time_matrix():
    matrix = TimeMatrix.query.all()
    return jsonify([m.to_dict() for m in matrix])

@bp.route("/admin/settings/time-matrix", methods=["POST"])
@jwt_required()
def update_time_matrix():
    data = request.get_json()
    # Expects a list of updates or a single update
    if not isinstance(data, list):
        data = [data]
    
    try:
        for item in data:
            # Check if exists
            entry = TimeMatrix.query.filter_by(
                animal_type_id=item['animal_type_id'],
                size_id=item['size_id'],
                coat_type_id=item['coat_type_id'],
                service_id=item['service_id']
            ).first()
            
            if entry:
                entry.duration_minutes = item['duration_minutes']
            else:
                entry = TimeMatrix(
                    animal_type_id=item['animal_type_id'],
                    size_id=item['size_id'],
                    coat_type_id=item['coat_type_id'],
                    service_id=item['service_id'],
                    duration_minutes=item['duration_minutes']
                )
                db.session.add(entry)
        
        db.session.commit()
        return jsonify({"msg": "Matrix updated"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


@bp.route("/webhooks/telegram/<int:admin_id>", methods=["POST"])
def telegram_webhook(admin_id):
    """
    Endpoint for Telegram Webhooks
    """
    try:
        data = request.get_json()
        if not data:
            return jsonify({"status": "error", "msg": "Empty payload"}), 400
            
        from app.services.telegram_service import TelegramService
        TelegramService.handle_webhook(admin_id, data)
        return jsonify({"status": "ok"}), 200
    except Exception as e:
        print(f"Error in telegram_webhook: {e}")
        traceback.print_exc()
        return jsonify({"status": "error", "msg": str(e)}), 500

# --- WHATSAPP EMBEDDED SIGNUP (TOKEN EXCHANGE) ---
@bp.route("/whatsapp/exchange-token", methods=["POST"])
def exchange_whatsapp_token():
    data = request.get_json() or {}
    code = data.get("code")
    
    if not code:
        return jsonify({"error": "Missing 'code' parameter"}), 400
        
    app_id = current_app.config.get('FACEBOOK_APP_ID')
    app_secret = current_app.config.get('FACEBOOK_APP_SECRET')
    
    if not app_id or not app_secret:
        return jsonify({"error": "Facebook App ID and Secret are not configured on the server"}), 500
        
    # Scambia il codice per un token di accesso
    # La documentazione di Meta per Embedded Signup richiede di chiamare l'endpoint oauth/access_token
    url = f"https://graph.facebook.com/v22.0/oauth/access_token?client_id={app_id}&client_secret={app_secret}&code={code}"
    
    try:
        response = requests.get(url)
        response_data = response.json()
        
        if response.status_code != 200:
            print(f"Error exchanging token: {response_data}")
            return jsonify({"error": "Failed to exchange token with Meta", "details": response_data}), 400
            
        access_token = response_data.get("access_token")
        
        if not access_token:
            return jsonify({"error": "Meta did not return an access_token", "details": response_data}), 400
            
        return jsonify({"access_token": access_token, "message": "Token exchanged successfully"}), 200
        
    except Exception as e:
        print(f"Exception exchanging token: {str(e)}")
        return jsonify({"error": "Internal server error during token exchange", "details": str(e)}), 500


# --- WHATSAPP FLOW (Existing) ---
@bp.route("/", methods=["POST", "GET"])
@bp.route("", methods=["POST", "GET"])
def flow_endpoint():
    # --- 1. Webhook Verification (GET) ---
    if request.method == "GET":
        mode = request.args.get("hub.mode")
        token = request.args.get("hub.verify_token")
        challenge = request.args.get("hub.challenge")
        
        # Use token from Config, fallback to hardcoded value
        VERIFY_TOKEN = current_app.config.get('WHATSAPP_VERIFY_TOKEN', "GROOMME_VERIFY_TOKEN")
        
        if mode and token:
            if mode == "subscribe" and token == VERIFY_TOKEN:
                print("WEBHOOK_VERIFIED")
                return challenge, 200
            else:
                return Response("Verification failed", status=403)
                
        return jsonify({"status": "active", "message": "WhatsApp Flow Endpoint is ready"})

    # --- 2. Webhook Event / Flow Data (POST) ---
    try:
        print("\n📨 Richiesta ricevuta (Webhook/Flow)...")
        
        # --- LOGGING DETTAGLIATO RICHIESTA ---
        print(f"🕒 Timestamp: {datetime.utcnow().isoformat()}", flush=True)
        print(f"🔗 Endpoint: {request.url}", flush=True)
        print(f"📋 Headers: {dict(request.headers)}", flush=True)
        
        # Leggiamo il raw body per essere sicuri di cosa arriva
        raw_data = request.get_data()
        print(f"📦 RAW BODY (len={len(raw_data)}): {raw_data.decode('utf-8', errors='replace')}", flush=True)
        
        if not raw_data:
            print("❌ Nessun dato ricevuto (Body vuoto)", flush=True)
            return Response("Empty Body", status=400)

        try:
            data = json.loads(raw_data)
            print(f"📦 Payload JSON Parsed: {json.dumps(data, indent=2)}", flush=True)
        except json.JSONDecodeError as e:
            print(f"❌ Errore parsing JSON: {e}", flush=True)
            return Response("Invalid JSON", status=400)
        
        # --- FINE LOGGING ---

        # Case A: Standard Webhook Event (e.g. Messages, Status Updates)
        if data.get("object") == "whatsapp_business_account":
            print("🔔 Standard Webhook Event received")
            
            # Identify Tenant
            admin_id = None
            try:
                entry = data.get('entry', [])[0]
                waba_id = entry.get('id')
                
                if waba_id:
                     from app.models.store_settings import StoreSettings
                     settings = StoreSettings.query.filter_by(whatsapp_business_account_id=waba_id).first()
                     if settings:
                         admin_id = settings.admin_id
                         print(f"🏢 Webhook Tenant identified via WABA ID: Admin {admin_id}")
                     else:
                         print(f"⚠️ Unknown WABA ID {waba_id}")
            except Exception as e:
                print(f"⚠️ Error identifying tenant from webhook: {e}")

            # Process in background or directly
            WhatsAppService.handle_webhook(data, admin_id=admin_id)
            return "OK", 200

        # Case C: Generic Webhook (e.g. Self-Test / External Notification)
        if data.get("event") == "booking.cancelled":
            print(f"🔄 WEBHOOK LOOPBACK RECEIVED: {json.dumps(data, indent=2)}")
            # Optionally emit to socket so frontend sees it
            socketio.emit('webhook_received', data)
            return "OK", 200

        # Case B: WhatsApp Flow Data (Encrypted)
        encrypted_flow_data = data.get("encrypted_flow_data")
        encrypted_aes_key = data.get("encrypted_aes_key")
        initial_vector = data.get("initial_vector")

        # 1. Decrittazione
        payload = {}
        aes_key = None
        iv_in = None
        is_encrypted = False

        if encrypted_flow_data:
            is_encrypted = True
            payload, aes_key, iv_in = SecurityManager.decrypt_payload(
                encrypted_flow_data, 
                encrypted_aes_key, 
                initial_vector
            )
            print(f"🔓 Decrittazione OK! Azione: {payload.get('action')} | Token: {payload.get('flow_token')}")
        else:
            # Fallback for unencrypted/debug
            # Only process if it looks like flow data (has 'action' or 'flow_token')
            if 'action' in data or 'flow_token' in data:
                print("⚠️ Nessun dato cifrato ricevuto. Tento di usare il JSON grezzo (Debug Mode).")
                payload = data
            else:
                # If it's neither standard webhook nor flow data, ignore or log
                print("⚠️ Unknown payload format")
                return "OK", 200
            
        action = payload.get("action")
        data_payload = payload.get("data", {}) or {}
        flow_token = payload.get("flow_token")
        
        # 2. Business Logic
        try:
            # Extract phone_number_id to identify tenant
            phone_number_id = None
            try:
                if 'entry' in data and data['entry']:
                    changes = data['entry'][0].get('changes', [])
                    if changes:
                        value = changes[0].get('value', {})
                        metadata = value.get('metadata', {})
                        phone_number_id = metadata.get('phone_number_id')
            except Exception as e:
                print(f"⚠️ Error extracting phone_number_id: {e}")

            # Find admin_id
            admin_id = 1 # Default fallback
            if phone_number_id:
                from app.models.store_settings import StoreSettings
                settings = StoreSettings.query.filter_by(whatsapp_phone_number_id=phone_number_id).first()
                if settings:
                    admin_id = settings.admin_id
                    print(f"🏢 Tenant identified: Admin ID {admin_id} (Phone ID: {phone_number_id})")
                else:
                    print(f"⚠️ Unknown Phone ID {phone_number_id}, using default Admin 1")

            print(f"⏳ Elaborazione FlowService: Action={action}")
            response_data = FlowService.process_flow(action, data_payload, flow_token, admin_id=admin_id)
            
            # Log dettagliato per debug richiesto
            json_response = json.dumps(response_data, indent=2)
            print(f"📤 Risposta Service Generata (Timestamp: {datetime.utcnow().isoformat()})")
            print(f"   Headers previsti: Content-Type=application/json (o text/plain se criptato)")
            print(f"   Body Preview: {json_response[:500]}...") # Limit to avoid flooding
        except Exception as flow_error:
            print(f"❌ Errore in FlowService: {flow_error}")
            traceback.print_exc()
            raise flow_error

        # 3. Crittazione Risposta
        if is_encrypted and aes_key and iv_in:
            print("🔒 Criptazione risposta in corso...")
            final_base64_string = SecurityManager.encrypt_response_inverted_iv(
                response_data, 
                aes_key, 
                iv_in
            )
            print(f"✅ Risposta criptata pronta per Meta (Lunghezza: {len(final_base64_string)})")
            return Response(final_base64_string, status=200, mimetype='text/plain')
        else:
            print("⚠️ Risposta NON criptata inviata (Debug Mode)")
            print("✅ Risposta accettata da Meta: HTTP 200 (Simulata lato server)")
            return jsonify(response_data)

    except Exception as e:
        error_msg = f"Error: {str(e)}\n{traceback.format_exc()}"
        print(f"❌ ERRORE SERVER CRITICO (Timestamp: {datetime.utcnow().isoformat()}):")
        print(error_msg)
        return Response(error_msg, status=500)

@bp.route("/health", methods=["GET"])
def health_check():
    return jsonify({"status": "ok", "db": "connected"})
