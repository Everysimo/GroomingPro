from app import db, socketio
from app.models.booking import Booking, BookingStatusLog
from app.services.whatsapp_service import WhatsAppService
from app.services.webhook_service import WebhookService
from app.services.notification_service import NotificationService, NotificationType
from datetime import datetime

class BookingService:
    @staticmethod
    def update_status(booking, new_status, user_id=None, reason=None, notify_whatsapp=True):
        """
        Updates the booking status and handles all side effects (logging, notifications, webhooks).
        Acts as the single source of truth for status changes.
        """
        if booking.status == new_status:
            return False

        old_status = booking.status
        
        # 1. Update Status
        booking.status = new_status
        
        # 2. Log Change
        log = BookingStatusLog(
            booking_id=booking.id,
            old_status=old_status,
            new_status=new_status,
            user_id=user_id,
            reason=reason or f"Status updated from {old_status} to {new_status}",
            timestamp=datetime.utcnow()
        )
        db.session.add(log)
        
        # 3. Notify Frontend (Socket via NotificationService)
        notif_type = NotificationType.INFO
        if new_status == 'confirmed':
            notif_type = NotificationType.CONFIRMATION
        elif new_status == 'cancelled':
            notif_type = NotificationType.CANCELLATION
        
        NotificationService.create_notification(
            type=notif_type,
            title=f"Stato Prenotazione Aggiornato",
            message=f"La prenotazione di {booking.customer.name if booking.customer else 'Cliente'} è ora {new_status}",
            booking_id=booking.id,
            recipient_id=booking.admin_id, # Scoped to admin
            link=f"/bookings/{booking.id}",
            metadata={"old_status": old_status, "new_status": new_status, "reason": reason}
        )
        
        # 4. Handle Specific Status Actions
        if new_status == 'cancelled':
            # Webhook Notification
            WebhookService.notify_cancellation(booking)
            
            # WhatsApp Notification (Action System)
            if notify_whatsapp:
                try:
                    # Uses AutomationRule to determine if/what to send
                    WhatsAppService.queue_message(booking, 'booking_cancelled')
                except Exception as e:
                    print(f"Error queuing cancellation template: {e}")
                    
        elif new_status == 'confirmed':
             if notify_whatsapp:
                try:
                    WhatsAppService.queue_message(booking, 'booking_created') # Or confirmation specific?
                    # Note: Original code used 'booking_created' for confirmation sometimes, 
                    # but usually 'booking_created' is for NEW bookings.
                    # If status changes to confirmed, maybe send confirmation?
                    # But let's stick to what was there: cancellation was the main one triggered on status change.
                    pass
                except Exception as e:
                    print(f"Error queuing confirmation template: {e}")

        return True
