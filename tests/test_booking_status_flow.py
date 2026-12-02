
import unittest
from unittest.mock import MagicMock, patch
from datetime import datetime, timedelta
from app import create_app, db
from app.models.booking import Booking, BookingStatusLog
from app.models.customer import Customer
from app.models.admin import Admin
from app.models.auto_messages import AutoMessageSend, AutomationRule
from app.services.booking_service import BookingService

class TestBookingStatusFlow(unittest.TestCase):
    def setUp(self):
        self.app = create_app('config.LocalConfig')
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()

        # Create Admin
        self.admin = Admin(username='testadmin', email='test@test.com')
        self.admin.set_password('password')
        db.session.add(self.admin)
        db.session.commit()

        # Create Customer
        self.customer = Customer(name='Mario Rossi', phone='393331234567')
        db.session.add(self.customer)
        db.session.commit()

        # Create Booking
        self.booking = Booking(
            customer_id=self.customer.id,
            admin_id=self.admin.id,
            datetime=datetime.utcnow() + timedelta(days=1),
            status='pending'
        )
        db.session.add(self.booking)
        db.session.commit()

        # Setup Automation Rules
        self.rule_cancel = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_cancelled',
            template_name='booking_cancelled',
            is_active=True
        )
        db.session.add(self.rule_cancel)
        
        self.rule_confirm = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_created', # Often used for confirmation
            template_name='booking_confirmation',
            is_active=True
        )
        db.session.add(self.rule_confirm)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def test_transition_pending_to_confirmed(self):
        """Test transition from pending to confirmed."""
        with patch('app.services.booking_service.socketio.emit') as mock_socket:
            BookingService.update_status(self.booking, 'confirmed', user_id=self.admin.id, reason="Admin confirmed")
            
            # Check DB
            self.assertEqual(self.booking.status, 'confirmed')
            
            # Check Log
            log = BookingStatusLog.query.filter_by(booking_id=self.booking.id).order_by(BookingStatusLog.timestamp.desc()).first()
            self.assertIsNotNone(log)
            self.assertEqual(log.old_status, 'pending')
            self.assertEqual(log.new_status, 'confirmed')
            self.assertEqual(log.reason, "Admin confirmed")
            
            # Check Socket
            mock_socket.assert_called()

    def test_transition_confirmed_to_cancelled(self):
        """Test transition from confirmed to cancelled triggers webhook and whatsapp."""
        self.booking.status = 'confirmed'
        db.session.commit()

        with patch('app.services.booking_service.WebhookService.notify_cancellation') as mock_webhook:
            with patch('app.services.whatsapp_service.WhatsAppService.queue_message') as mock_whatsapp:
                BookingService.update_status(self.booking, 'cancelled', user_id=self.admin.id, reason="Customer request")
                
                self.assertEqual(self.booking.status, 'cancelled')
                
                # Verify Side Effects
                mock_webhook.assert_called_once_with(self.booking)
                mock_whatsapp.assert_called_once_with(self.booking, 'booking_cancelled')

    def test_transition_to_completed(self):
        """Test transition to completed."""
        self.booking.status = 'confirmed'
        db.session.commit()
        
        BookingService.update_status(self.booking, 'completed', user_id=self.admin.id)
        self.assertEqual(self.booking.status, 'completed')
        
        log = BookingStatusLog.query.filter_by(booking_id=self.booking.id).first()
        self.assertEqual(log.new_status, 'completed')

    def test_idempotency(self):
        """Test that updating to same status does nothing."""
        self.booking.status = 'confirmed'
        db.session.commit()
        
        result = BookingService.update_status(self.booking, 'confirmed', user_id=self.admin.id)
        self.assertFalse(result)
        
        # Ensure no new log
        logs = BookingStatusLog.query.filter_by(booking_id=self.booking.id).all()
        self.assertEqual(len(logs), 0)

if __name__ == '__main__':
    unittest.main()
