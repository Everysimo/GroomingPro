import sys
import os
from app import create_app, db
from config import config
from sqlalchemy import text, inspect

def fix():
    print("Starting database state check...")
    
    # Get config based on APP_ENV
    app_env = os.environ.get('APP_ENV', 'local')
    config_class = config.get(app_env, config['default'])
    
    app = create_app(config_class=config_class)
    with app.app_context():
        try:
            inspector = inspect(db.engine)
            # Check if admins table exists
            if not inspector.has_table('admins'):
                print("Table 'admins' does not exist. Skipping check.")
                return

            columns = [c['name'] for c in inspector.get_columns('admins')]
            print(f"Admin columns: {columns}")
            
            has_token = 'reset_token' in columns
            
            # Get current revision
            current_rev = None
            try:
                with db.engine.connect() as conn:
                    # Check if alembic_version table exists
                    if inspector.has_table('alembic_version'):
                        result = conn.execute(text("SELECT version_num FROM alembic_version"))
                        current_rev = result.scalar()
                        print(f"Current Alembic Revision: {current_rev}")
                    else:
                        print("alembic_version table not found.")
            except Exception as e:
                print(f"Error reading alembic_version: {e}")

            # The revision that introduces the column
            target_rev = '822b501f6adb'
            # The revision before that
            prev_rev = 'adbadf141e42'
            
            if not has_token:
                print("Column 'reset_token' is MISSING.")
                if current_rev == target_rev:
                    print(f"Mismatch detected: DB claims to be at {target_rev} but column is missing.")
                    print(f"Downgrading alembic_version to {prev_rev} to force re-application.")
                    
                    with db.engine.begin() as conn:
                        conn.execute(text("UPDATE alembic_version SET version_num = :rev"), {"rev": prev_rev})
                    print(f"Successfully updated alembic_version to {prev_rev}")
                else:
                    print(f"Current revision ({current_rev}) is not {target_rev}. Assuming standard upgrade will work.")
            else:
                print("Column 'reset_token' EXISTS. State looks correct.")

            # Check for booking_status_logs table existence and potentially skip migration if it exists
            if inspector.has_table('booking_status_logs'):
                 print("Table 'booking_status_logs' ALREADY EXISTS.")
                 # If we are at a revision before 71c6bd510a2d but the table exists, we might have an issue
                 # But usually the error is "relation already exists" when running upgrade.
                 # We can try to fast-forward if we are stuck before it?
                 # Or we can drop the table if we want to be destructive (dangerous).
                 # Better approach for this specific error: 
                 # The user is getting "relation "booking_status_logs" already exists" during upgrade.
                 # This means Alembic tries to create it, but it's there.
                 # This usually happens if a previous migration failed halfway or was applied manually.
                 pass


                
        except Exception as e:
            print(f"An unexpected error occurred during check: {e}")

if __name__ == '__main__':
    fix()
