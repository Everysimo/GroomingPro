import time
import sys
import logging
import os
from datetime import datetime
import pytz
from app import create_app
from app.scheduler import check_completed_bookings, check_message_queue
from config import config

# Configure Logging
log_level = os.environ.get('LOG_LEVEL', 'INFO').upper()
logging.basicConfig(
    level=getattr(logging, log_level, logging.INFO),
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.FileHandler("worker.log"),
        logging.StreamHandler(sys.stdout)
    ]
)
logger = logging.getLogger("Worker")

def run_worker():
    """
    Main worker loop that executes scheduled tasks.
    Designed to be robust and auto-recovering.
    """
    env = os.environ.get('APP_ENV', 'local')
    logger.info(f"Initializing Worker Service in '{env}' mode...")
    
    # Disable the internal scheduler thread in create_app, since we are running the loop here
    os.environ['SCHEDULER_ENABLED'] = 'false'
    
    try:
        app = create_app(config[env])
    except Exception as e:
        logger.critical(f"Failed to create app: {e}")
        return

    logger.info("Worker Service Started. Monitoring tasks...")
    
    last_print_time = 0
    
    while True:
        current_time = time.time()
        
        # Stampa di heartbeat ogni 10 secondi per visibilità
        if current_time - last_print_time > 10:
            rome_tz = pytz.timezone('Europe/Rome')
            now_str = datetime.now(rome_tz).strftime("%H:%M:%S")
            logger.info(f"Worker heartbeat [{now_str}] - Checking rules and queues...")
            last_print_time = current_time

        try:
            with app.app_context():
                # 1. Mark completed bookings
                # logger.debug("Checking completed bookings...")
                check_completed_bookings(app)
                
                # 2. Process Message Queue (Sending pre-queued messages)
                # This naturally handles booking_created, booking_reminder, and batch_reminder
                # logger.debug("Processing message queue...")
                check_message_queue(app)
                
        except KeyboardInterrupt:
            logger.info("Worker stopped by user.")
            break
        except Exception as e:
            logger.error(f"Critical Worker Error: {e}")
            logger.info("Auto-recovering in 5 seconds...")
            time.sleep(5)
            continue
            
        # Sleep to prevent high CPU usage
        time.sleep(1) # Check every second for responsiveness

if __name__ == "__main__":
    run_worker()
