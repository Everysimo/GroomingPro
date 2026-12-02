from functools import wraps
from flask import jsonify
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity
from app.models.admin import Admin

def system_admin_required():
    """
    Middleware (decoratore) per verificare che l'utente corrente abbia il ruolo 'system_admin'.
    
    1. Assicura che l'utente sia autenticato verificando il token JWT.
    2. Recupera l'Admin corrispondente al token dal database.
    3. Controlla che il campo `role` dell'Admin sia 'system_admin'.
    
    Se i controlli falliscono, restituisce un errore 403 Forbidden.
    
    Utilizzo:
    @bp.route('/some-admin-route')
    @system_admin_required()
    def my_admin_route():
        pass
    """
    def wrapper(fn):
        @wraps(fn)
        def decorator(*args, **kwargs):
            # 1. Verifica che ci sia un token JWT valido nella richiesta
            verify_jwt_in_request()
            
            # Recupera l'ID utente dal token
            current_user_id = get_jwt_identity()
            
            # 2. Verifica che l'utente esista nel database
            admin = Admin.query.get(current_user_id)
            if not admin:
                return jsonify({
                    "msg": "Accesso negato. Utente non trovato."
                }), 403
                
            # 3. Verifica che il ruolo dell'utente sia 'system_admin'
            if admin.role != 'system_admin':
                return jsonify({
                    "msg": "Accesso negato. Richiesti privilegi di System Admin."
                }), 403
                
            # Procede con l'esecuzione della funzione decorata
            return fn(*args, **kwargs)
        return decorator
    return wrapper
