import smtplib
import logging
import threading
import time
import ssl
import socket
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from flask import current_app, render_template
from typing import List, Union
import re
from email.utils import parseaddr

logger = logging.getLogger(__name__)

class EmailService:
    EMAIL_REGEX = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'

    @staticmethod
    def _validate_email(email: str) -> bool:
        return bool(re.match(EmailService.EMAIL_REGEX, email))

    @staticmethod
    def _send_async(app, subject: str, recipients: List[str], html_body: str, text_body: str = None, admin_id: int = None):
        """
        Internal method to send email asynchronously with retry logic.
        """
        # Create a separate logger for this thread context if needed, or use the global one
        thread_name = threading.current_thread().name
        logger.info(f"[{thread_name}] Starting email sending task to: {recipients}")

        with app.app_context():
            server = app.config.get('MAIL_SERVER')
            port = int(app.config.get('MAIL_PORT', 587))
            use_tls = str(app.config.get('MAIL_USE_TLS', 'true')).lower() == 'true'
            username = app.config.get('MAIL_USERNAME')
            password = app.config.get('MAIL_PASSWORD')
            sender = app.config.get('MAIL_DEFAULT_SENDER')
            debug = str(app.config.get('MAIL_DEBUG', 'false')).lower() == 'true'

            if not server or not username or not password:
                logger.warning(f"[{thread_name}] Email configuration missing. Logging content instead.")
                logger.info(f"--- MOCK EMAIL TO {recipients} ---")
                logger.info(f"Subject: {subject}")
                logger.info(f"Body: {text_body or 'HTML Content'}")
                return

            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = sender
            msg["To"] = ", ".join(recipients)
            
            from email.utils import formatdate, make_msgid, parseaddr
            msg["Date"] = formatdate(localtime=True)
            
            # Extract domain from sender for Message-ID
            realname, email_address = parseaddr(sender)
            domain = email_address.split('@')[-1] if '@' in email_address else None
            msg["Message-ID"] = make_msgid(domain=domain)

            if text_body:
                msg.attach(MIMEText(text_body, "plain"))
            
            if html_body:
                msg.attach(MIMEText(html_body, "html"))

            max_retries = 3
            retry_delay = 2 # seconds, exponential backoff
            
            # Smart Port Strategy: Try configured port first, then fallback to alternate standard port
            primary_port = port
            alternate_port = 465 if primary_port == 587 else 587
            ports_to_try = [primary_port]
            
            # Only add alternate if it's different (avoid duplicates)
            if alternate_port != primary_port:
                ports_to_try.append(alternate_port)

            last_error = None

            for attempt in range(max_retries):
                try:
                    current_port = ports_to_try[attempt % len(ports_to_try)] # Alternate ports on retries
                    logger.info(f"[{thread_name}] Connecting to SMTP server {server}:{current_port} (Attempt {attempt+1}/{max_retries})")
                    
                    smtp = None
                    try:
                        # Determine connection type based on port
                        if current_port == 465:
                            logger.info(f"[{thread_name}] Using SMTP_SSL for port 465")
                            # Create a default context but allow unverified if it fails later
                            context = ssl.create_default_context()
                            smtp = smtplib.SMTP_SSL(server, current_port, context=context, timeout=30)
                        else:
                            logger.info(f"[{thread_name}] Using SMTP for port {current_port}")
                            smtp = smtplib.SMTP(server, current_port, timeout=30)
                        
                        if debug:
                            smtp.set_debuglevel(1)
                        
                        smtp.ehlo()
                        
                        # Handle STARTTLS for non-SSL ports (usually 587)
                        if current_port != 465 and use_tls:
                            logger.info(f"[{thread_name}] Initiating STARTTLS")
                            try:
                                context = ssl.create_default_context()
                                smtp.starttls(context=context)
                                logger.info(f"[{thread_name}] STARTTLS successful")
                                smtp.ehlo()
                            except (ssl.SSLCertVerificationError, ssl.CertificateError) as ssl_err:
                                logger.warning(f"[{thread_name}] SSL Verification Failed: {ssl_err}. Retrying with unverified context.")
                                # Close tainted connection
                                try:
                                    smtp.quit()
                                except:
                                    pass
                                
                                # Reconnect
                                logger.info(f"[{thread_name}] Reconnecting for unverified STARTTLS...")
                                smtp = smtplib.SMTP(server, current_port, timeout=30)
                                if debug:
                                    smtp.set_debuglevel(1)
                                smtp.ehlo()
                                
                                # Retry with unverified context
                                context = ssl._create_unverified_context()
                                smtp.starttls(context=context)
                                logger.info(f"[{thread_name}] Unverified STARTTLS successful")
                                smtp.ehlo()
                        
                        logger.info(f"[{thread_name}] Authenticating as {username}")
                        smtp.login(username, password)
                        
                        logger.info(f"[{thread_name}] Sending email...")
                        smtp.sendmail(sender, recipients, msg.as_string())
                        
                        smtp.quit()
                        logger.info(f"[{thread_name}] Email sent successfully to {recipients}")
                        return

                    except (ssl.SSLCertVerificationError, ssl.CertificateError) as ssl_err:
                        # Catch SSL errors during initial connection (for port 465)
                         if current_port == 465:
                            logger.warning(f"[{thread_name}] SSL Verification Failed on port 465: {ssl_err}. Retrying with unverified context.")
                            try:
                                if smtp: smtp.quit()
                            except:
                                pass
                            
                            # Retry 465 with unverified context
                            context = ssl._create_unverified_context()
                            smtp = smtplib.SMTP_SSL(server, current_port, context=context, timeout=30)
                            if debug: smtp.set_debuglevel(1)
                            smtp.ehlo()
                            
                            logger.info(f"[{thread_name}] Authenticating as {username}")
                            smtp.login(username, password)
                            smtp.sendmail(sender, recipients, msg.as_string())
                            smtp.quit()
                            logger.info(f"[{thread_name}] Email sent successfully to {recipients} (Unverified SSL)")
                            return
                         else:
                             raise ssl_err

                except smtplib.SMTPAuthenticationError as e:
                    logger.critical(f"[{thread_name}] SMTP Authentication Error: {e}")
                    last_error = e
                    break # Don't retry auth errors
                except (socket.timeout, TimeoutError, OSError) as e:
                     # Handle network timeouts specifically
                     logger.error(f"[{thread_name}] Network Timeout/Error connecting to {server}:{current_port} - {e}")
                     last_error = e
                     # Ensure cleanup
                     try:
                        if smtp: smtp.quit()
                     except:
                        pass
                     
                     if attempt < max_retries - 1:
                        logger.info(f"[{thread_name}] Retrying in {retry_delay} seconds...")
                        time.sleep(retry_delay)
                        retry_delay *= 2 
                     else:
                        # Fallback logic handles the final failure
                        pass

                except Exception as e:
                    logger.error(f"[{thread_name}] Failed to send email: {e}", exc_info=True)
                    last_error = e
                    try:
                        if smtp: smtp.quit()
                    except:
                        pass

                    if attempt < max_retries - 1:
                        logger.info(f"[{thread_name}] Retrying in {retry_delay} seconds...")
                        time.sleep(retry_delay)
                        retry_delay *= 2 # Exponential backoff
                    else:
                        pass # Proceed to fallback logic
            
            # If loop finishes without return, we failed
            logger.critical(f"[{thread_name}] Max retries reached. Email sending failed permanently.")
            
            # --- FALLBACK NOTIFICATION LOGIC ---
            try:
                from app import db
                from app.models.communication_log import CommunicationLog
                from app.models.notification import Notification
                import os
                
                # 1. Log to CommunicationLog
                log_entry = CommunicationLog(
                    direction='outbound',
                    message_type='email_error',
                    status='failed',
                    message_body=f"Subject: {subject}\nTo: {', '.join(recipients)}",
                    error_details=str(last_error)
                )
                db.session.add(log_entry)
                
                # 2. In-App Notification (if admin_id known)
                if admin_id:
                    notif = Notification(
                        recipient_id=admin_id,
                        type='system_error',
                        title='Email Delivery Failed',
                        message=f"Failed to send email '{subject}' to {', '.join(recipients)}. Error: {str(last_error)}",
                        is_read=False
                    )
                    db.session.add(notif)
                
                db.session.commit()
                
                # 3. WhatsApp System Alert (if configured)
                system_phone = os.environ.get('SYSTEM_ADMIN_PHONE')
                if system_phone:
                    from app.services.whatsapp_service import WhatsAppService
                    try:
                        # Attempt to send a simple text alert via WhatsApp
                        # We use 'hello_world' as a ping or a generic template if available.
                        # Ideally we should have a 'system_alert' template.
                        # Fallback to hello_world for now just to trigger a notification on the phone.
                        # Or better: check if we can send a free text (usually not allowed outside 24h window).
                        # So we use hello_world as a "Ping" that something is wrong.
                        WhatsAppService.send_hello_world(system_phone)
                        logger.info(f"[{thread_name}] Sent WhatsApp alert to system admin {system_phone}")
                    except Exception as wa_err:
                        logger.error(f"[{thread_name}] Failed to send WhatsApp alert: {wa_err}")
                        
            except Exception as db_err:
                logger.error(f"[{thread_name}] Failed to log email failure to DB: {db_err}")


    @staticmethod
    def send_email(subject: str, recipients: Union[str, List[str]], template_name: str, **context):
        """
        Sends an email using a Jinja2 template.
        """
        if isinstance(recipients, str):
            recipients = [recipients]
            
        # Validate emails
        valid_recipients = []
        for r in recipients:
            if not r: continue
            
            # Extract email from "Name <email>" format if present
            name, addr = parseaddr(r)
            if EmailService._validate_email(addr):
                valid_recipients.append(addr)
            elif EmailService._validate_email(r): # Fallback
                valid_recipients.append(r)
                
        if not valid_recipients:
            logger.error(f"No valid recipients provided. Original list: {recipients}")
            return False
            
        recipients = valid_recipients

        try:
            logger.info(f"Preparing to send email '{subject}' to {recipients} using template '{template_name}'")
            # Render templates in the main thread while we have the request context
            try:
                html_body = render_template(f"email/{template_name}.html", **context)
            except Exception as render_err:
                logger.error(f"Template rendering failed: {render_err}")
                raise render_err

            # Simple text fallback
            text_body = f"Please view this email in an HTML compatible client.\n\n"
            if 'code' in context:
                text_body += f"Your code is: {context['code']}\n"
            elif context:
                # Format context nicely
                for key, value in context.items():
                     text_body += f"{key}: {value}\n" 
            
            # Start async thread
            app = current_app._get_current_object() # Get the real app object to pass to thread
            
            # Extract admin_id if present in context
            admin_id = context.get('admin_id')
            
            thread = threading.Thread(
                target=EmailService._send_async,
                args=(app, subject, recipients, html_body, text_body, admin_id)
            )
            thread.start()
            return True
        except Exception as e:
            logger.error(f"Error preparing email: {e}")
            return False

    @staticmethod
    def send_deletion_code(email: str, code: str):
        return EmailService.send_email(
            subject="Codice di Conferma Eliminazione Account",
            recipients=email,
            template_name="deletion_code",
            code=code
        )

    @staticmethod
    def send_deletion_completed(email: str):
        return EmailService.send_email(
            subject="Account Eliminato con Successo",
            recipients=email,
            template_name="deletion_confirmed"
        )

    @staticmethod
    def send_reset_password_code(email: str, code: str):
        return EmailService.send_email(
            subject="Reset Password - GroomMe",
            recipients=email,
            template_name="reset_password",
            code=code
        )
