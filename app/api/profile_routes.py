from flask import Blueprint, request, jsonify, current_app, url_for
from flask_jwt_extended import jwt_required, get_jwt_identity
from werkzeug.utils import secure_filename
from app import db
from app.models.admin import Admin
from app.models.store_settings import StoreSettings
import os
import re
from datetime import datetime

bp = Blueprint('profile', __name__)

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'svg'}

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def validate_email(email):
    pattern = r'^[\w\.-]+@[\w\.-]+\.\w+$'
    return re.match(pattern, email) is not None

def validate_password_strength(password):
    if len(password) < 8:
        return False, "Password must be at least 8 characters long"
    if not re.search(r"[A-Z]", password):
        return False, "Password must contain at least one uppercase letter"
    if not re.search(r"[a-z]", password):
        return False, "Password must contain at least one lowercase letter"
    if not re.search(r"\d", password):
        return False, "Password must contain at least one digit"
    return True, ""

@bp.route('/profile', methods=['GET'])
@jwt_required()
def get_profile():
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404
    
    return jsonify(admin.to_dict())

@bp.route('/profile', methods=['PUT'])
@jwt_required()
def update_profile():
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404
    
    data = request.get_json()
    
    # Update username if provided
    if 'username' in data:
        admin.username = data['username']
        
    # Update email if provided
    if 'email' in data:
        if not validate_email(data['email']):
            return jsonify({"msg": "Invalid email format"}), 400
        # Check if email is already taken by another user
        existing_user = Admin.query.filter_by(email=data['email']).first()
        if existing_user and existing_user.id != admin.id:
            return jsonify({"msg": "Email already in use"}), 400
        admin.email = data['email']
        
    # Update password if provided
    if 'password' in data and data['password']:
        is_valid, error_msg = validate_password_strength(data['password'])
        if not is_valid:
            return jsonify({"msg": error_msg}), 400
        admin.set_password(data['password'])
        
    try:
        db.session.commit()
        return jsonify(admin.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": str(e)}), 500

@bp.route('/store-settings', methods=['GET'])
@jwt_required()
def get_store_settings():
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404
    
    settings = admin.store_settings
    if not settings:
        # Create default empty settings if not exist
        settings = StoreSettings(admin_id=admin.id)
        db.session.add(settings)
        db.session.commit()
        
    return jsonify(settings.to_dict())

@bp.route('/store-settings', methods=['PUT'])
@jwt_required()
def update_store_settings():
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404
    
    settings = admin.store_settings
    if not settings:
        settings = StoreSettings(admin_id=admin.id)
        db.session.add(settings)
    
    # Check if request has file or json
    if request.content_type and request.content_type.startswith('multipart/form-data'):
        # Handle form data (including file upload)
        store_name = request.form.get('store_name')
        store_description = request.form.get('store_description')
        store_address = request.form.get('store_address')
        store_phone = request.form.get('store_phone')
        store_email = request.form.get('store_email')
        is_whatsapp_enabled = request.form.get('is_whatsapp_enabled')
        is_telegram_enabled = request.form.get('is_telegram_enabled')
        is_sms_enabled = request.form.get('is_sms_enabled')
        
        if store_name: settings.store_name = store_name
        if store_description: settings.store_description = store_description
        if store_address: settings.store_address = store_address
        if store_phone: settings.store_phone = store_phone
        if store_email: settings.store_email = store_email
        if is_whatsapp_enabled is not None: settings.is_whatsapp_enabled = is_whatsapp_enabled.lower() == 'true'
        if is_telegram_enabled is not None: settings.is_telegram_enabled = is_telegram_enabled.lower() == 'true'
        if is_sms_enabled is not None: settings.is_sms_enabled = is_sms_enabled.lower() == 'true'
        
        # Handle Logo Upload
        if 'logo' in request.files:
            file = request.files['logo']
            if file and file.filename != '':
                if not allowed_file(file.filename):
                    return jsonify({"msg": "Invalid file type. Allowed: jpg, png, svg"}), 400
                
                # Check file size (Flask handles MAX_CONTENT_LENGTH, but we can double check)
                file.seek(0, os.SEEK_END)
                size = file.tell()
                file.seek(0)
                if size > 5 * 1024 * 1024: # 5MB
                    return jsonify({"msg": "File too large. Max 5MB"}), 400
                
                filename = secure_filename(f"store_{admin.id}_{int(datetime.now().timestamp())}_{file.filename}")
                upload_folder = current_app.config['UPLOAD_FOLDER']
                if not os.path.exists(upload_folder):
                    os.makedirs(upload_folder)
                    
                file.save(os.path.join(upload_folder, filename))
                
                # Generate URL
                settings.store_logo_url = f"/static/uploads/{filename}"
                
    else:
        # Handle JSON data
        data = request.get_json()
        if not data:
             return jsonify({"msg": "No data provided"}), 400
             
        if 'store_name' in data: settings.store_name = data['store_name']
        if 'store_description' in data: settings.store_description = data['store_description']
        if 'store_address' in data: settings.store_address = data['store_address']
        if 'store_phone' in data: settings.store_phone = data['store_phone']
        if 'store_email' in data: settings.store_email = data['store_email']
        if 'is_whatsapp_enabled' in data: settings.is_whatsapp_enabled = bool(data['is_whatsapp_enabled'])
        if 'is_telegram_enabled' in data: settings.is_telegram_enabled = bool(data['is_telegram_enabled'])
        if 'is_sms_enabled' in data: settings.is_sms_enabled = bool(data['is_sms_enabled'])
        # store_logo_url should be updated via file upload usually, or direct URL
        if 'store_logo_url' in data: settings.store_logo_url = data['store_logo_url']

    try:
        db.session.commit()

        return jsonify(settings.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": str(e)}), 500
