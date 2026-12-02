import logging
from flask import Blueprint, request, jsonify, current_app
from app import db, limiter
from app.models.admin import Admin
from app.models.audit_log import AuditLog
from app.services.email_service import EmailService
from app.services.initialization_service import initialize_new_admin_data
from datetime import datetime, timedelta
import secrets
import re
from werkzeug.security import generate_password_hash

logger = logging.getLogger(__name__)

bp = Blueprint('auth', __name__)

def log_audit(action, details=None, user_id=None):
    try:
        log = AuditLog(
            user_id=user_id,
            action=action,
            ip_address=request.remote_addr,
            details=details
        )
        db.session.add(log)
        db.session.commit()
    except Exception as e:
        logger.error(f"Failed to create audit log: {e}")

def validate_password(password):
    password_regex = r"^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>\/?]).{8,}$"
    if not re.match(password_regex, password):
        errors = []
        if len(password) < 8:
            errors.append("Almeno 8 caratteri")
        if not re.search(r"[A-Z]", password):
            errors.append("Almeno una lettera maiuscola")
        if not re.search(r"\d", password):
            errors.append("Almeno un numero")
        if not re.search(r"[!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>\/?]", password):
            errors.append("Almeno un carattere speciale")
        return False, "La password non soddisfa i requisiti di sicurezza: " + ", ".join(errors)
    return True, ""

@bp.route("/register", methods=["POST"])
@limiter.limit("10 per hour")
def register():
    data = request.get_json()
    
    username = data.get("username")
    email = data.get("email")
    password = data.get("password")
    
    if username:
        username = username.strip()
    if email:
        email = email.strip()
    
    if not username or not email or not password:
        return jsonify({"msg": "Tutti i campi sono obbligatori"}), 400
        
    is_valid, error_msg = validate_password(password)
    if not is_valid:
        return jsonify({"msg": error_msg}), 400
        
    try:
        if Admin.query.filter_by(username=username).first():
            return jsonify({"msg": "Nome utente già esistente"}), 400
            
        if Admin.query.filter_by(email=email).first():
            return jsonify({"msg": "Email già registrata"}), 400
            
        new_admin = Admin(
            username=username,
            email=email
        )
        print(f"DEBUG: Registering user {username} with email {email}")
        new_admin.set_password(password)
        
        db.session.add(new_admin)
        db.session.commit()
        
        # Initialize default data for the new admin
        try:
            initialize_new_admin_data(new_admin.id)
        except Exception as e:
            logger.error(f"Failed to initialize data for user {username}: {e}")
            # We don't rollback the user creation, but we log the error
            # Ideally we might want to retry or alert
        
        log_audit("REGISTER", f"User registered: {username}", user_id=new_admin.id)
        
        return jsonify({"msg": "Registrazione completata con successo", "user": new_admin.to_dict()}), 201
    except Exception as e:
        db.session.rollback()
        logger.error(f"Registration Error: {str(e)}")
        return jsonify({"error": f"Registration failed: {str(e)}"}), 500

@bp.route("/forgot-password", methods=["POST"])
@limiter.limit("3 per minute")
def forgot_password():
    data = request.get_json()
    email = data.get("email")
    print(f"DEBUG: forgot_password hit for {email}")
    
    if not email:
        return jsonify({"msg": "L'email è obbligatoria"}), 400
        
    # Audit log attempt
    log_audit("FORGOT_PASSWORD_REQUEST", f"Request for email: {email}")

    admin = Admin.query.filter_by(email=email).first()
    
    if not admin:
        # Per sicurezza non riveliamo se l'email esiste o no
        return jsonify({"msg": "Se l'email è registrata, riceverai un codice di reset"}), 200
        
    # Genera token (codice numerico a 6 cifre per semplicità via SMS/Email)
    token = str(secrets.randbelow(1000000)).zfill(6)
    # Validità 30 minuti come richiesto
    expiry = datetime.utcnow() + timedelta(minutes=30)
    
    admin.reset_token = token
    admin.reset_token_expiry = expiry
    db.session.commit()
    
    # Invio reale via Email
    try:
        EmailService.send_reset_password_code(email, token)
        logger.info(f"DEBUG: Reset email sent to {email}")
    except Exception as e:
        logger.error(f"ERROR: Failed to send reset email: {e}", exc_info=True)
        # Non ritorniamo errore al client per non rivelare info, ma logghiamo
    
    return jsonify({"msg": "Se l'email è registrata, riceverai un codice di reset"}), 200

@bp.route("/reset-password", methods=["POST"])
@limiter.limit("5 per minute")
def reset_password():
    data = request.get_json()
    email = data.get("email")
    token = data.get("token")
    new_password = data.get("new_password")
    
    if not email or not token or not new_password:
        return jsonify({"msg": "Tutti i campi sono obbligatori"}), 400
        
    admin = Admin.query.filter_by(email=email).first()
    
    if not admin:
        log_audit("RESET_PASSWORD_FAILED", f"Unknown email: {email}")
        return jsonify({"msg": "Codice non valido o scaduto"}), 400

    # Verifica token
    if not admin.reset_token or admin.reset_token != token:
        log_audit("RESET_PASSWORD_FAILED", "Invalid token", user_id=admin.id)
        return jsonify({"msg": "Codice non valido o scaduto"}), 400
        
    if not admin.reset_token_expiry or admin.reset_token_expiry < datetime.utcnow():
        log_audit("RESET_PASSWORD_FAILED", "Expired token", user_id=admin.id)
        return jsonify({"msg": "Codice scaduto"}), 400

    # Validazione nuova password
    is_valid, error_msg = validate_password(new_password)
    if not is_valid:
        return jsonify({"msg": error_msg}), 400
        
    try:
        admin.set_password(new_password)
        admin.reset_token = None
        admin.reset_token_expiry = None
        db.session.commit()
        
        log_audit("RESET_PASSWORD_SUCCESS", "Password updated successfully", user_id=admin.id)
        
        return jsonify({"msg": "Password aggiornata con successo"}), 200
    except Exception as e:
        db.session.rollback()
        logger.error(f"Reset Password Error: {e}")
        return jsonify({"error": str(e)}), 500
