from flask import Blueprint, request, jsonify
from app import db
from app.models.global_settings import GlobalSettings
from app.models.admin import Admin
from app.models.store_settings import StoreSettings
from app.utils.decorators import system_admin_required

bp = Blueprint('system_admin', __name__)

@bp.route('/global-settings', methods=['GET'])
@system_admin_required()
def get_global_settings():
    settings = GlobalSettings.query.first()
    if not settings:
        settings = GlobalSettings()
        db.session.add(settings)
        db.session.commit()
    return jsonify(settings.to_dict())

@bp.route('/global-settings', methods=['POST'])
@system_admin_required()
def update_global_settings():
    data = request.json
    settings = GlobalSettings.query.first()
    if not settings:
        settings = GlobalSettings()
        db.session.add(settings)
        
    if 'whatsapp_phone_number_id' in data:
        settings.whatsapp_phone_number_id = data['whatsapp_phone_number_id']
    if 'whatsapp_business_account_id' in data:
        settings.whatsapp_business_account_id = data['whatsapp_business_account_id']
    if 'whatsapp_access_token' in data:
        settings.whatsapp_access_token = data['whatsapp_access_token']
    if 'telegram_bot_token' in data:
        settings.telegram_bot_token = data['telegram_bot_token']
    if 'telegram_bot_username' in data:
        settings.telegram_bot_username = data['telegram_bot_username']
    if 'sms_api_key' in data:
        settings.sms_api_key = data['sms_api_key']

    db.session.commit()
    return jsonify({"msg": "Global settings updated successfully", "settings": settings.to_dict()})

@bp.route('/groomers', methods=['GET'])
@system_admin_required()
def get_groomers():
    groomers = Admin.query.filter_by(role='groomer').all()
    return jsonify([g.to_dict() for g in groomers])

@bp.route('/groomers/<int:admin_id>/settings', methods=['GET'])
@system_admin_required()
def get_groomer_settings(admin_id):
    groomer = Admin.query.get_or_404(admin_id)
    if groomer.role != 'groomer':
        return jsonify({"msg": "L'utente specificato non è un tolettatore"}), 400
        
    if not groomer.store_settings:
        return jsonify({"msg": "Il tolettatore non ha ancora configurato le impostazioni"}), 404
        
    return jsonify(groomer.store_settings.to_dict())

@bp.route('/groomers/<int:admin_id>/settings', methods=['PUT'])
@system_admin_required()
def update_groomer_settings(admin_id):
    groomer = Admin.query.get_or_404(admin_id)
    if groomer.role != 'groomer':
        return jsonify({"msg": "L'utente specificato non è un tolettatore"}), 400
        
    settings = groomer.store_settings
    if not settings:
        return jsonify({"msg": "Il tolettatore non ha ancora configurato le impostazioni"}), 404
        
    data = request.json
    
    # Allow System Admin to force channels activation/deactivation
    if 'is_whatsapp_enabled' in data:
        settings.is_whatsapp_enabled = bool(data['is_whatsapp_enabled'])
    if 'is_telegram_enabled' in data:
        settings.is_telegram_enabled = bool(data['is_telegram_enabled'])
    if 'is_sms_enabled' in data:
        settings.is_sms_enabled = bool(data['is_sms_enabled'])
        
    db.session.commit()
    
    return jsonify({
        "msg": "Impostazioni del tolettatore aggiornate con successo", 
        "settings": settings.to_dict()
    })
