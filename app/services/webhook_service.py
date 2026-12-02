import requests
from app.models.webhook_subscription import WebhookSubscription
from flask import current_app
from datetime import datetime
import json
import threading

class WebhookService:
    @staticmethod
    def notify_cancellation(booking):
        """
        Sends a cancellation webhook to all subscribed endpoints.
        """
        try:
            # Fetch active subscriptions for 'booking.cancelled'
            subscriptions = WebhookSubscription.query.filter_by(
                event_type='booking.cancelled', 
                is_active=True
            ).all()
            
            if not subscriptions:
                current_app.logger.info("No active webhook subscriptions for cancellation.")
                return

            payload = {
                "event": "booking.cancelled",
                "booking_id": booking.id,
                "user_id": booking.customer_id,
                "timestamp": datetime.utcnow().isoformat(),
                "details": {
                    "reason": "User requested cancellation",
                    "status": "cancelled"
                }
            }

            # Send webhooks asynchronously to avoid blocking the main thread
            # In a production environment, use a task queue like Celery or RQ
            for sub in subscriptions:
                threading.Thread(
                    target=WebhookService.send_webhook,
                    args=(sub.url, payload, sub.secret_token)
                ).start()

        except Exception as e:
            current_app.logger.error(f"Error in notify_cancellation: {e}")

    @staticmethod
    def send_webhook(url, payload, secret_token=None):
        """
        Helper method to send the HTTP POST request.
        """
        headers = {
            "Content-Type": "application/json",
            "User-Agent": "PetGroomingBookingSystem/1.0"
        }
        
        if secret_token:
            headers["X-Webhook-Secret"] = secret_token

        try:
            # Using current_app might fail in a thread if context is not pushed
            # But print is safe
            print(f"Sending webhook to {url}...")
            response = requests.post(url, json=payload, headers=headers, timeout=10)
            print(f"Webhook sent to {url}. Status: {response.status_code}")
            
            # Here you could log the attempt to a WebhookLog table if required
            
        except Exception as e:
            print(f"Failed to send webhook to {url}: {e}")
