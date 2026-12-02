from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate
from flask_jwt_extended import JWTManager
from flask_cors import CORS
from flask_socketio import SocketIO
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from config import Config
from app.utils.security import SecurityManager
from flask import g, request
import time
import logging
import sys
import os

db = SQLAlchemy()
migrate = Migrate()
jwt = JWTManager()
cors = CORS()
socketio = SocketIO()
limiter = Limiter(key_func=get_remote_address)

def create_app(config_class=Config):
    app = Flask(__name__)
    
    # Se la configurazione passata non ha SQLALCHEMY_DATABASE_URI, usa LocalConfig di default
    if not hasattr(config_class, 'SQLALCHEMY_DATABASE_URI') or not config_class.SQLALCHEMY_DATABASE_URI:
        from config import LocalConfig
        app.config.from_object(LocalConfig)
    else:
        app.config.from_object(config_class)

    # Configure Logging for Production (Render)
    if not app.debug and not app.testing:
        if app.config.get('LOG_TO_STDOUT') or os.environ.get('RENDER'):
            stream_handler = logging.StreamHandler(sys.stdout)
            stream_handler.setLevel(logging.INFO)
            app.logger.addHandler(stream_handler)
            app.logger.setLevel(logging.INFO)
            app.logger.info('GroomMe startup on Render')

    # Inizializza estensioni
    db.init_app(app)
    migrate.init_app(app, db, render_as_batch=True)
    jwt.init_app(app)
    limiter.init_app(app)
    # Configurazione CORS più permissiva per evitare problemi con upload e header
    cors.init_app(app, resources={
        r"/*": {
            "origins": "*",
            "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization", "X-Requested-With"],
            "expose_headers": ["Content-Type", "Authorization"]
        }
    })
    socketio.init_app(app, cors_allowed_origins="*")

    # Inizializza Security Manager
    try:
        SecurityManager.load_key(
            key_path=app.config.get('PRIVATE_KEY_PATH'), 
            passphrase=app.config.get('PRIVATE_KEY_PASSPHRASE'),
            content=app.config.get('PRIVATE_KEY_CONTENT')
        )
    except Exception as e:
        print(f"Attenzione: Impossibile caricare la chiave all'avvio: {e}")

    @app.before_request
    def _start_timer():
        g._request_start_ts = time.perf_counter()

    @app.after_request
    def _log_timing(response):
        try:
            start = g.get('_request_start_ts')
            if start is not None:
                end = time.perf_counter()
                duration = end - start
                app.logger.info(f"{request.method} {request.path} {response.status_code} {duration:.4f}s")
        except Exception:
            pass
        return response

    # Importa modelli per assicurare che siano registrati con SQLAlchemy
    from app.models.admin import Admin
    from app.models.global_settings import GlobalSettings
    from app.models.store_settings import StoreSettings
    from app.models.customer import Customer
    from app.models.animal import Animal, AnimalType, Breed, Size, CoatType
    from app.models.service import Service
    from app.models.booking import Booking, BookingAnimal, BookingService, BookingStatusLog
    from app.models.schedule import WorkingDay, Availability
    from app.models.time_matrix import TimeMatrix
    from app.models.auto_messages import AutoMessageSettings, AutoMessage, AutoMessageSend
    from app.models.communication_log import CommunicationLog
    from app.models.webhook_subscription import WebhookSubscription
    from app.models.notification import Notification
    from app.models.audit_log import AuditLog
    from app.models.scheduler_log import SchedulerLog

    # Registra Blueprints
    from app.api.routes import bp as api_bp
    from app.api.availability_routes import bp as availability_bp
    from app.api.services_routes import bp as services_bp
    from app.api.profile_routes import bp as profile_bp
    from app.api.auto_messages_routes import bp as auto_messages_bp
    from app.api.auth_routes import bp as auth_bp
    from app.api.notification_routes import bp as notifications_bp
    from app.api.privacy_routes import bp as privacy_bp
    from app.api.debug_routes import bp as debug_bp
    from app.api.system_admin_routes import bp as system_admin_bp
    
    app.register_blueprint(api_bp, url_prefix='/api')
    app.register_blueprint(availability_bp, url_prefix='/api/availability')
    app.register_blueprint(services_bp, url_prefix='/api/services')
    app.register_blueprint(profile_bp, url_prefix='/api')
    app.register_blueprint(auto_messages_bp, url_prefix='/api/auto-messages')
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(notifications_bp, url_prefix='/api/notifications')
    app.register_blueprint(privacy_bp, url_prefix='/api/privacy')
    if app.debug or app.testing or os.environ.get('FLASK_ENV') != 'production':
        app.register_blueprint(debug_bp, url_prefix='/api/debug')
    app.register_blueprint(system_admin_bp, url_prefix='/api/system-admin')
    # Registra anche alla root per evitare errori 404 se l'utente dimentica /api
    app.register_blueprint(api_bp, url_prefix='/', name='api_root')

    # Start the scheduler (only if not testing and not running db commands)
    is_flask_db = len(sys.argv) > 1 and sys.argv[1] == 'db'
    
    # Check if we are in the reloader process (to avoid starting scheduler twice)
    # WERKZEUG_RUN_MAIN is set to "true" in the reloader worker process
    # If not using reloader, it's not set, so we should start scheduler anyway
    is_reloader_worker = os.environ.get("WERKZEUG_RUN_MAIN") == "true"
    is_main_process_without_reloader = os.environ.get("WERKZEUG_RUN_MAIN") is None
    
    # Check environment variable to force disable scheduler (e.g. in production with dedicated worker)
    # Default to TRUE (enable) unless explicitly set to 'false'
    scheduler_enabled = os.environ.get("SCHEDULER_ENABLED", "true").lower() == "true"
    
    should_start_scheduler = (
        scheduler_enabled
        and not app.config.get('TESTING') 
        and not is_flask_db 
        and (is_reloader_worker or is_main_process_without_reloader)
    )

    if should_start_scheduler:
        from app.scheduler import start_scheduler
        # Avoid starting if already started (though create_app is usually called once per process)
        if not getattr(app, 'scheduler_started', False):
            app.logger.info("Initializing Scheduler...")
            start_scheduler(app)
            app.scheduler_started = True
    else:
        app.logger.info(f"Scheduler skipped. Enabled={scheduler_enabled}, Testing={app.config.get('TESTING')}, DB={is_flask_db}, Reloader={is_reloader_worker}, MainNoReloader={is_main_process_without_reloader}")

    return app
