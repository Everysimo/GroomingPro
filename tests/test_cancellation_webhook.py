import unittest
from unittest.mock import patch, MagicMock
from app import create_app, db
from app.models.booking import Booking, BookingStatusLog
from app.models.customer import Customer
from app.models.webhook_subscription import WebhookSubscription
from app.services.whatsapp_service import WhatsAppService
from app.services.webhook_service import WebhookService
from datetime import datetime

class TestCancellationWebhook(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.config['TESTING'] = True
        self.app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
        self.client = self.app.test_client()
        self.app_context = self.app.app_context()
        self.app_context.push()
        
        db.drop_all() # Ensure clean state
        db.create_all()

        # Create dummy customer and booking
        # Use random phone to avoid collision if drop_all fails
        import random
        phone = f"39333{random.randint(1000000, 9999999)}"
        self.customer = Customer(name="Test User", phone=phone)
        db.session.add(self.customer)
        db.session.commit()

        self.booking = Booking(
            customer_id=self.customer.id,
            datetime=datetime.utcnow(),
            status='confirmed'
        )
        db.session.add(self.booking)
        db.session.commit()

        # Create dummy webhook subscription
        self.subscription = WebhookSubscription(
            event_type='booking.cancelled',
            url='http://example.com/webhook',
            secret_token='test-token'
        )
        db.session.add(self.subscription)
        db.session.commit()
        
        self.phone = phone # Store for tests

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.services.webhook_service.requests.post')
    @patch('app.services.whatsapp_service.WhatsAppService.send_text_message')
    def test_cancellation_flow(self, mock_send_text, mock_post):
        # Setup mock for requests.post
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_post.return_value = mock_response

        # Simulate cancellation from authorized user
        payload = f"cancel_{self.booking.id}"
        sender_phone = self.phone # Matches customer phone

        # Call the service directly
        WhatsAppService.process_booking_response(sender_phone, payload, "msg_id_123")

        # Verify booking status updated
        updated_booking = Booking.query.get(self.booking.id)
        self.assertEqual(updated_booking.status, 'cancelled')

        # Verify webhook sent
        mock_post.assert_called()
        args, kwargs = mock_post.call_args
        self.assertEqual(args[0], 'http://example.com/webhook')
        self.assertEqual(kwargs['json']['event'], 'booking.cancelled')
        self.assertEqual(kwargs['json']['booking_id'], self.booking.id)
        self.assertEqual(kwargs['headers']['X-Webhook-Secret'], 'test-token')

    @patch('app.services.whatsapp_service.WhatsAppService.send_text_message')
    def test_unauthorized_cancellation(self, mock_send_text):
        # Simulate cancellation from unauthorized user
        payload = f"cancel_{self.booking.id}"
        sender_phone = "393339999999" # Different phone

        # Call the service directly
        WhatsAppService.process_booking_response(sender_phone, payload, "msg_id_123")

        # Verify booking status NOT updated
        updated_booking = Booking.query.get(self.booking.id)
        self.assertEqual(updated_booking.status, 'confirmed')

        # Verify warning message sent
        mock_send_text.assert_called_with(sender_phone, "Non sei autorizzato a modificare questa prenotazione.", None)

if __name__ == '__main__':
    unittest.main()
