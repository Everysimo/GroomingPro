import time
import threading
from datetime import datetime, timedelta
import pytz
from app import db
from app.models.booking import Booking, BookingStatusLog
from app.models.communication_log import CommunicationLog
from app.models.auto_messages import AutoMessage, AutomationRule, AutoMessageSend
from app.services.whatsapp_service import WhatsAppService
from app.services.email_service import EmailService
import json
import logging

from app.models.scheduler_log import SchedulerLog

# Global state removed in favor of DB lock
# LAST_BATCH_RUN_DATE = None 

def check_completed_bookings(app):
    """
    Checks for confirmed bookings that have passed and marks them as completed.
    """
    with app.app_context():
        try:
            now = datetime.utcnow()
            # Find confirmed bookings in the past
            expired_bookings = Booking.query.filter(
                Booking.status == 'confirmed',
                Booking.datetime < now
            ).all()

            count = 0
            for booking in expired_bookings:
                # Log transition
                log = BookingStatusLog(
                    booking_id=booking.id,
                    old_status='confirmed',
                    new_status='completed',
                    reason='Auto-completed by system (time passed)',
                    timestamp=datetime.utcnow()
                )
                booking.status = 'completed'
                db.session.add(log)
                count += 1
            
            if count > 0:
                db.session.commit()
                app.logger.info(f"Auto-completed {count} bookings.")
                
        except Exception as e:
            app.logger.error(f"Error in auto-complete job: {e}")
            db.session.rollback()

def _process_rule_reminder(app, rule, now):
    """
    Process a specific reminder rule for bookings.
    """
    try:
        # Parse trigger config
        config = {}
        if rule.trigger_config:
            try:
                config = json.loads(rule.trigger_config)
            except:
                pass
        
        offset_minutes = config.get('offset_minutes', 1440) # Default 24h
        
        # Calculate target booking time range
        # If offset is 24h (1440m), we want bookings happening in (now + 24h)
        # We check for bookings in a small window to avoid double processing?
        # Better approach: Find bookings that match the criteria and haven't had this reminder sent.
        
        target_time_start = now + timedelta(minutes=offset_minutes)
        target_time_end = target_time_start + timedelta(minutes=15) # 15 min window
        
        # Find bookings in this window
        bookings = Booking.query.filter(
            Booking.datetime >= target_time_start,
            Booking.datetime <= target_time_end,
            Booking.status.in_(['attesa', 'pending', 'In Attesa'])
        ).all()
        
        count = 0
        for booking in bookings:
            # Check if we already sent this specific reminder type for this booking
            # This requires checking CommunicationLog or AutoMessageSend
            # For now, we'll rely on the queueing logic to dedup if needed, or simple check
            
            # Simple check: if message of this type exists for this booking
            existing = AutoMessageSend.query.filter_by(
                booking_id=booking.id, 
                message_type=f"rule_{rule.id}"
            ).first()
            
            if not existing:
                # Send/Queue reminder
                # We use a custom message type to track this specific rule execution
                msg_type = f"rule_{rule.id}"
                
                # Logic to queue message...
                # For now, just logging as this function was partially broken in previous code
                # and might be superseded by the batch job for the main reminder flow.
                # However, we keep it for custom rules.
                pass

    except Exception as e:
        app.logger.error(f"Error processing rule {rule.id}: {e}")

def check_daily_reminders(app):
    """
    Checks and sends WhatsApp reminders for bookings based on AutomationRules.
    Runs periodically (e.g. every 10 min) to catch different offsets.
    """
    with app.app_context():
        try:
            now = datetime.utcnow()
            
            # Fetch all active reminder rules
            rules = AutomationRule.query.filter_by(
                trigger_type='booking_reminder',
                is_active=True
            ).all()
            
            if not rules:
                # app.logger.info("No active reminder rules found. Skipping reminders.")
                return

            for rule in rules:
                _process_rule_reminder(app, rule, now)

        except Exception as e:
            app.logger.error(f"Error in reminder scheduler: {e}")

def run_daily_batch_job(app, rule=None):
    """
    Esegue il job batch giornaliero per i reminder (oggi + domani).
    Supporta regole personalizzate (AutomationRule) o default system logic.
    """
    with app.app_context():
        try:
            # Determine parameters from rule or defaults
            status_filter = ['attesa', 'pending', 'In Attesa']
            template_name_override = None
            
            if rule:
                app.logger.info(f"Starting Batch Job for Rule ID {rule.id} ({rule.template_name})")
                try:
                    config = json.loads(rule.trigger_config or '{}')
                    if config.get('status_filter'):
                        status_filter = [config.get('status_filter')]
                    template_name_override = rule.template_name
                except:
                    app.logger.warning(f"Invalid config for rule {rule.id}")
            else:
                app.logger.info("Starting System Default Daily Batch Reminder Job...")
            
            from app.models.booking import Booking
            from app.services.whatsapp_service import WhatsAppService
            
            # Use Europe/Rome timezone for date calculation
            rome_tz = pytz.timezone('Europe/Rome')
            now_rome = datetime.now(rome_tz)
            ref_date = now_rome.date()
            next_day = ref_date + timedelta(days=1)
            
            # Convert back to UTC for DB query if DB stores UTC (assuming DB stores naive datetime as UTC or consistent)
            # Usually booking.datetime is stored as naive datetime. If it represents local time, we use it directly.
            # If it represents UTC, we need to convert range. 
            # Assuming booking.datetime is UTC:
            
            # Start of today (Rome) in UTC
            start_dt_rome = datetime.combine(ref_date, datetime.min.time())
            start_dt_rome = rome_tz.localize(start_dt_rome)
            start_dt_utc = start_dt_rome.astimezone(pytz.utc).replace(tzinfo=None)
            
            # End of next day (Rome) in UTC
            end_dt_rome = datetime.combine(next_day, datetime.max.time())
            end_dt_rome = rome_tz.localize(end_dt_rome)
            end_dt_utc = end_dt_rome.astimezone(pytz.utc).replace(tzinfo=None)
            
            bookings = Booking.query.filter(
                Booking.datetime >= start_dt_utc,
                Booking.datetime <= end_dt_utc,
                Booking.status.in_(status_filter)
            ).order_by(Booking.datetime.asc()).all()
            
            results = {
                "total_found": len(bookings),
                "processed": 0,
                "success": 0,
                "failed": 0,
                "details": []
            }
            
            app.logger.info(f"[Batch Job] Found {len(bookings)} bookings for {ref_date} to {next_day}")

            for booking in bookings:
                try:
                    # Logic to determine template
                    template_name = template_name_override
                    
                    if not template_name:
                        template_name = WhatsAppService._get_template_for_trigger(booking.admin_id, 'booking_reminder')
                        if not template_name:
                            template_name = 'booking_reminder_flow'
                    
                    lang = 'it'
                    if template_name == 'booking_reminder_flow':
                        lang = 'en'
                        
                    res = WhatsAppService.send_template_reminder(booking, template_name=template_name, language_code=lang)
                    
                    success = False
                    error_msg = None
                    if isinstance(res, dict) and 'messages' in res:
                        success = True
                    elif res is True:
                        success = True
                    else:
                        success = False
                        error_msg = str(res)
                        
                    if success:
                        results["success"] += 1
                        booking.status = 'reminder_sent'
                        # Commit immediately to prevent double processing and ensure data safety
                        try:
                            db.session.commit()
                        except Exception as commit_err:
                            app.logger.error(f"[Batch Job] Commit failed for booking {booking.id}: {commit_err}")
                            db.session.rollback()
                            # Mark as failed in results even if sent, because DB update failed
                            results["success"] -= 1 
                            results["failed"] += 1
                            error_msg = f"Message sent but DB commit failed: {commit_err}"

                        results["details"].append({
                            "booking_id": booking.id,
                            "status": "success" if not error_msg else "failed",
                            "error": error_msg
                        })
                    else:
                        results["failed"] += 1
                        results["details"].append({
                            "booking_id": booking.id,
                            "status": "failed",
                            "error": error_msg
                        })
                        
                    results["processed"] += 1
                    
                except Exception as e:
                    app.logger.error(f"[Batch Job] Error booking {booking.id}: {e}")
                    db.session.rollback() # Rollback any pending changes for this booking
                    results["failed"] += 1
                    results["details"].append({
                        "booking_id": booking.id,
                        "status": "error",
                        "error": str(e)
                    })
            
            # Final commit not strictly needed if we commit per booking, but good for safety if anything else changed
            # db.session.commit() 
            
            # Invia Report Email only for system job or if configured
            if not rule: 
                _send_daily_report_email(app, results, ref_date)
            
            app.logger.info(f"Daily Batch Job Completed. Stats: {json.dumps(results, default=str)}")
            return results
            
        except Exception as e:
            app.logger.error(f"Critical Error in Daily Batch Job: {e}")
            db.session.rollback()
            return None

def _send_daily_report_email(app, results, date_ref):
    """
    Invia un report email con i risultati del batch.
    """
    try:
        # Get admin email or default sender
        recipient = app.config.get('MAIL_DEFAULT_SENDER')
        if not recipient:
            app.logger.warning("No MAIL_DEFAULT_SENDER configured. Skipping email report.")
            return

        subject = f"Daily Batch Reminder Report - {date_ref}"
        
        # Prepare context for template
        context = {
            "date": date_ref,
            "results": results,
            "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }
        
        EmailService.send_email(
            subject=subject,
            recipients=[recipient],
            template_name="batch_report", # uses batch_report.html
            **context
        )
        app.logger.info(f"Report email sent to {recipient}")
        
    except Exception as e:
        app.logger.error(f"Failed to send report email: {e}")

def check_system_batch_job(app):
    """
    Checks if it's time to run the daily batch job (10:00 AM Europe/Rome).
    Uses SchedulerLog for concurrency control and idempotency.
    """
    with app.app_context():
        try:
            rome_tz = pytz.timezone('Europe/Rome')
            now_rome = datetime.now(rome_tz)
            
            # Log scheduler status periodically (e.g. at minute 0 of every hour)
            if now_rome.minute == 0 and now_rome.second < 15:
                 app.logger.info(f"[Scheduler Heartbeat] Rome Time: {now_rome}")

            # Check if it's 10:00 AM
            if now_rome.hour == 10:
                current_date = now_rome.date()
                
                # Check DB for existing run for today
                existing_run = SchedulerLog.query.filter_by(run_date=current_date, trigger_type='scheduled').first()
                
                if not existing_run:
                    app.logger.info(f"Attempting to trigger scheduled daily batch job for {current_date}")
                    
                    # Create lock entry
                    new_run = SchedulerLog(
                        run_date=current_date,
                        status='running',
                        started_at=datetime.utcnow(),
                        trigger_type='scheduled'
                    )
                    db.session.add(new_run)
                    try:
                        db.session.commit()
                        # If commit succeeds, we own the lock
                        
                        # Run the job
                        app.logger.info(f"Lock acquired. Running batch job for {current_date}")
                        results = run_daily_batch_job(app)
                        
                        total_processed = 0
                        total_errors = 0
                        
                        if results:
                            # Update status to success
                            new_run.status = 'success'
                            
                            # Parse flat results from run_daily_batch_job
                            # results = {"total_found": N, "processed": N, "success": N, "failed": N, "details": [...]}
                            
                            new_run.bookings_processed = results.get("processed", 0)
                            new_run.bookings_errors = results.get("failed", 0)
                            
                            # Store simplified details (summary only)
                            # We don't want to store huge JSON if many bookings
                            simple_res = {
                                "total_found": results.get("total_found", 0),
                                "success": results.get("success", 0),
                                "failed": results.get("failed", 0)
                            }
                            new_run.details = json.dumps(simple_res)
                        else:
                            # Failed
                            new_run.status = 'failed'
                            new_run.details = "Critical error in run_daily_batch_job (returned None)"
                        
                        new_run.completed_at = datetime.utcnow()
                        db.session.commit()
                        app.logger.info(f"Batch job finished for {current_date}. Status: {new_run.status}. Processed: {total_processed}, Errors: {total_errors}")
                        
                    except Exception as e:
                        # If commit failed (IntegrityError), another worker started it
                        db.session.rollback()
                        app.logger.info(f"Batch job for {current_date} already started by another worker (or DB error: {e})")
                else:
                    # Already run or running
                    if existing_run.status == 'running':
                        start_time = existing_run.started_at or datetime.utcnow()
                        if (datetime.utcnow() - start_time).total_seconds() > 3600:
                             app.logger.warning(f"Batch job for {current_date} stuck in 'running' state since {existing_run.started_at}")
                    # else:
                    #     app.logger.debug(f"Batch job already completed for {current_date}")
                    pass
                    
        except Exception as e:
            app.logger.error(f"Error in check_system_batch_job: {e}")

def check_batch_rules(app):
    """
    Checks for 'batch_reminder' rules that are scheduled for the current time.
    """
    with app.app_context():
        try:
            rome_tz = pytz.timezone('Europe/Rome')
            now_rome = datetime.now(rome_tz)
            current_time_str = now_rome.strftime("%H:%M")
            
            # Fetch all active batch_reminder rules
            rules = AutomationRule.query.filter_by(
                trigger_type='batch_reminder',
                is_active=True
            ).all()
            
            for rule in rules:
                try:
                    config = json.loads(rule.trigger_config or '{}')
                    scheduled_time = config.get('scheduled_time')
                    
                    if scheduled_time == current_time_str:
                        # Check if already run today
                        last_run = rule.last_run_at
                        if last_run:
                            # Convert last_run (UTC) to Rome time
                            last_run_rome = pytz.utc.localize(last_run).astimezone(rome_tz)
                            if last_run_rome.date() == now_rome.date():
                                # Already ran today
                                continue
                        
                        # Run the job
                        app.logger.info(f"Triggering batch rule {rule.id} at {scheduled_time}")
                        results = run_daily_batch_job(app, rule=rule)
                        
                        # Update rule stats
                        if results:
                            rule.last_run_at = datetime.utcnow()
                            rule.last_run_status = 'success'
                            rule.last_run_count = results.get('success', 0)
                        else:
                            rule.last_run_at = datetime.utcnow()
                            rule.last_run_status = 'failed'
                        
                        db.session.commit()
                        
                except Exception as e:
                    app.logger.error(f"Error processing batch rule {rule.id}: {e}")
                    
        except Exception as e:
            app.logger.error(f"Error in check_batch_rules: {e}")

def check_message_queue(app):
    """
    Checks and processes pending messages in the queue.
    """
    with app.app_context():
        WhatsAppService.process_queue()

def start_scheduler(app):
    """
    Starts the background scheduler.
    """
    def run_job():
        app.logger.info("Scheduler thread started.")
        while True:
            try:
                check_completed_bookings(app)
                check_daily_reminders(app)
                check_batch_rules(app)  # Add this check
                check_system_batch_job(app)
                check_message_queue(app)
            except Exception as e:
                app.logger.error(f"Critical error in scheduler loop: {e}")
            
            # Sleep for 10 seconds
            time.sleep(10)

    thread = threading.Thread(target=run_job, daemon=True)
    thread.start()
    app.logger.info("Scheduler started.")
