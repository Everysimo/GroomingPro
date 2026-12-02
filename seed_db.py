import os
from config import config
from app import create_app, db
from app.utils.seed import seed_references

# Get config based on APP_ENV
app_env = os.environ.get('APP_ENV', 'local')
config_class = config.get(app_env, config['default'])
app = create_app(config_class=config_class)

if __name__ == "__main__":
    with app.app_context():
        print(f"🌱 Seeding database in {app_env} mode...")
        try:
            # Ensure tables exist (in case stamp was run on empty db, but unlikely if create_all ran)
            db.create_all() 
            seed_references()
        except Exception as e:
            print(f"❌ Error seeding database: {e}")
            import traceback
            traceback.print_exc()
