import os
import sys
# Monkey patch must be the very first thing
import eventlet
eventlet.monkey_patch()

from dotenv import load_dotenv
from config import config

# Force load .env from project root at startup
basedir = os.path.abspath(os.path.dirname(__file__))
env_path = os.path.join(basedir, '.env')

print(f"--- STARTUP DIAGNOSTICS ---")
print(f"CWD: {os.getcwd()}")
print(f"Script Path: {basedir}")
print(f".env path: {env_path}")
print(f".env exists: {os.path.exists(env_path)}")

if os.path.exists(env_path):
    load_dotenv(env_path, override=True)
    print(f"✅ Loaded .env explicitly in run.py")
    
    # Check key variables immediately
    phone_id = os.environ.get('WHATSAPP_PHONE_NUMBER_ID')
    print(f"ENV CHECK: WHATSAPP_PHONE_NUMBER_ID='{phone_id}'")
else:
    print(f"❌ .env NOT FOUND at {env_path}")

print("---------------------------")

from app import create_app, db, socketio
from app.utils.seed import seed_references
from flask_migrate import upgrade

# Determine configuration mode
app_env = os.environ.get('APP_ENV', 'local')
print(f"🔧 Configuration Mode: {app_env}")
config_class = config.get(app_env, config['default'])

app = create_app(config_class=config_class)

if __name__ == "__main__":
    with app.app_context():
        # Applica le migrazioni del database
        upgrade()
        print("✅ Database aggiornato (migrazioni applicate).")
        
        # Popola i dati iniziali
        seed_references()
    
    print("🚀 Server Refactored avviato su http://0.0.0.0:5000")
    print(f"📡 SocketIO Async Mode: {socketio.async_mode}")
    socketio.run(app, host="0.0.0.0", port=5000, debug=True, allow_unsafe_werkzeug=True)
