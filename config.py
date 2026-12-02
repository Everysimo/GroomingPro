import os
from dotenv import load_dotenv

# Force absolute path loading for .env
basedir = os.path.abspath(os.path.dirname(__file__))
env_path = os.path.join(basedir, '.env')
if os.path.exists(env_path):
    load_dotenv(env_path, override=True)
    print(f"[OK] Loaded .env from {env_path}")
    print(f"   MAIL_USERNAME found in env: {'Yes' if os.environ.get('MAIL_USERNAME') else 'No'}")
else:
    print(f"[WARN] .env not found at {env_path}")

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'dev-secret-key-change-in-production'
    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY') or SECRET_KEY
    
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
        "pool_recycle": 300,
    }
    
    # Configurazione Sicurezza
    PRIVATE_KEY_PATH = os.environ.get('PRIVATE_KEY_PATH') or 'private.pem'
    PRIVATE_KEY_CONTENT = os.environ.get('PRIVATE_KEY_CONTENT')
    PRIVATE_KEY_PASSPHRASE = os.environ.get('PRIVATE_KEY_PASSPHRASE')

    # Uploads
    UPLOAD_FOLDER = os.path.join(os.getcwd(), 'app', 'static', 'uploads')
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16MB max upload size

    # WhatsApp Configuration
    WHATSAPP_PHONE_NUMBER_ID = os.environ.get('WHATSAPP_PHONE_NUMBER_ID')
    WHATSAPP_BUSINESS_ACCOUNT_ID = os.environ.get('WHATSAPP_BUSINESS_ACCOUNT_ID')
    WHATSAPP_ACCESS_TOKEN = os.environ.get('WHATSAPP_ACCESS_TOKEN')
    WHATSAPP_VERIFY_TOKEN = os.environ.get('WHATSAPP_VERIFY_TOKEN')
    WHATSAPP_FLOW_ID = os.environ.get('WHATSAPP_FLOW_ID')
    FACEBOOK_APP_ID = os.environ.get('FACEBOOK_APP_ID')
    FACEBOOK_APP_SECRET = os.environ.get('FACEBOOK_APP_SECRET')

    # Base URL for Webhooks (e.g. https://my-app.onrender.com or https://my-ngrok-url.ngrok-free.dev)
    BASE_URL = os.environ.get('BASE_URL')

    # Email Configuration
    # Support both Flask-Mail style (MAIL_*) and standard SMTP style (SMTP_*)
    MAIL_SERVER = os.environ.get('MAIL_SERVER') or os.environ.get('SMTP_HOST', 'smtp.gmail.com')
    MAIL_PORT = int(os.environ.get('MAIL_PORT') or os.environ.get('SMTP_PORT', 587))
    MAIL_USE_TLS = (os.environ.get('MAIL_USE_TLS') or os.environ.get('SMTP_SECURE', 'true')).lower() == 'true'
    MAIL_USERNAME = os.environ.get('MAIL_USERNAME') or os.environ.get('SMTP_USER')
    MAIL_PASSWORD = os.environ.get('MAIL_PASSWORD') or os.environ.get('SMTP_PASS')
    MAIL_DEFAULT_SENDER = os.environ.get('MAIL_DEFAULT_SENDER', 'noreply@groomme.it')
    MAIL_DEBUG = os.environ.get('MAIL_DEBUG', 'false').lower() == 'true'

    print(f"WhatsApp Config Loaded: PHONE_ID='{WHATSAPP_PHONE_NUMBER_ID}', WABA_ID='{WHATSAPP_BUSINESS_ACCOUNT_ID}'")
    print(f"Email Config Loaded: SERVER='{MAIL_SERVER}', PORT={MAIL_PORT}, TLS={MAIL_USE_TLS}, SENDER='{MAIL_DEFAULT_SENDER}', USER='{MAIL_USERNAME}'")

class LocalConfig(Config):
    # Allow DATABASE_URL from environment (e.g. Docker), otherwise fallback to SQLite
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL')
    
    # Fix for SQLAlchemy 1.4+ which requires postgresql:// instead of postgres://
    if SQLALCHEMY_DATABASE_URI and SQLALCHEMY_DATABASE_URI.startswith("postgres://"):
        SQLALCHEMY_DATABASE_URI = SQLALCHEMY_DATABASE_URI.replace("postgres://", "postgresql://", 1)
    
    if not SQLALCHEMY_DATABASE_URI:
        db_name = 'app_v3.db'
        if not os.path.isabs(db_name):
             db_name = os.path.join(os.getcwd(), db_name)
        SQLALCHEMY_DATABASE_URI = 'sqlite:///' + db_name
        
    print(f"Loaded LocalConfig. Database URI: {SQLALCHEMY_DATABASE_URI}")

class DevelopmentConfig(Config):
    # Use environment variables, expect DATABASE_URL for Render
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL')
    if SQLALCHEMY_DATABASE_URI and SQLALCHEMY_DATABASE_URI.startswith("postgres://"):
        SQLALCHEMY_DATABASE_URI = SQLALCHEMY_DATABASE_URI.replace("postgres://", "postgresql://", 1)
    
    print(f"Loaded DevelopmentConfig. Database URI: {SQLALCHEMY_DATABASE_URI}")

class ProductionConfig(Config):
    # Same as Development for now, targeting Render
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL')
    if SQLALCHEMY_DATABASE_URI and SQLALCHEMY_DATABASE_URI.startswith("postgres://"):
        SQLALCHEMY_DATABASE_URI = SQLALCHEMY_DATABASE_URI.replace("postgres://", "postgresql://", 1)

    print(f"Loaded ProductionConfig. Database URI: {SQLALCHEMY_DATABASE_URI}")

class TestingConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    WTF_CSRF_ENABLED = False

config = {
    'local': LocalConfig,
    'dev': DevelopmentConfig,
    'prod': ProductionConfig,
    'testing': TestingConfig,
    'default': LocalConfig
}
