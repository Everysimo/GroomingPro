
import unittest
from unittest.mock import patch, MagicMock
from datetime import datetime, timedelta
import json
import pytz

from app import create_app, db
from app.models.admin import Admin
from app.models.customer import Customer
from app.models.booking import Booking
from app.models.auto_messages import AutomationRule, AutoMessageSend
from app.services.whatsapp_service import WhatsAppService

class TestBatchReminderFlow(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        
        # Need to clean up first in case a previous test failed to tear down
        db.session.remove()
        db.drop_all()
        db.create_all()
        
        self.admin = Admin(username="admin_test_batch", email="admin_test_batch@test.com", password_hash="hash")
        db.session.add(self.admin)
        db.session.commit()
        
        self.customer = Customer(admin_id=self.admin.id, name="Test", phone="1234567890")
        db.session.add(self.customer)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.services.whatsapp_service.AutoMessageSettings')
    def test_batch_rule_pre_queueing(self, mock_settings):
        """Test that a booking creation correctly pre-queues a batch reminder."""
        # Mock settings
        mock_settings.query.get.return_value = MagicMock(service_enabled=True)
        # 1. Create a batch rule for 10:00 AM
        rule = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='batch_reminder',
            template_name='test_template',
            trigger_config=json.dumps({"scheduled_time": "10:00", "status_filter": "attesa"}),
            is_active=True
        )
        db.session.add(rule)
        db.session.commit()

        # 2. Create a booking for tomorrow at 15:00
        rome_tz = pytz.timezone('Europe/Rome')
        now_rome = datetime.now(rome_tz)
        tomorrow = now_rome + timedelta(days=1)
        booking_time = datetime.combine(tomorrow.date(), datetime.min.time()).replace(hour=15, minute=0)
        
        booking = Booking(admin_id=self.admin.id, customer_id=self.customer.id, datetime=booking_time, status='attesa')
        db.session.add(booking)
        db.session.commit()

        # 3. Simulate what routes.py does
        with patch('app.services.whatsapp_service.AutoMessageSettings') as mock_inner_settings:
            mock_inner_settings.query.get.return_value = MagicMock(service_enabled=True)
            res = WhatsAppService.schedule_future_reminders(booking)
            
        db.session.commit() # Ensure records are saved

        self.assertTrue(res, "schedule_future_reminders returned False")

        # 4. Verify queue
        queued = AutoMessageSend.query.filter_by(booking_id=booking.id).first()
        self.assertIsNotNone(queued, "No message was queued. Check if scheduled_at logic failed.")
        self.assertEqual(queued.message_type, 'batch_reminder')
        self.assertEqual(queued.status, 'pending')
        
        # Check if scheduled for today at 10:00 (day before booking)
        expected_rome = datetime.combine(now_rome.date(), datetime.min.time()).replace(hour=10, minute=0)
        expected_utc = rome_tz.localize(expected_rome).astimezone(pytz.utc).replace(tzinfo=None)
        
        self.assertEqual(queued.scheduled_at, expected_utc)

    @patch('app.services.whatsapp_service.AutoMessageSettings')
    @patch('app.services.whatsapp_service.WhatsAppService.send_template_reminder')
    def test_batch_processing_and_status_filter(self, mock_send, mock_settings):
        """Test that worker processes the queue and respects the status filter."""
        mock_send.return_value = {"messages": [{"id": "123"}]}
        
        # 1. Create pending message
        booking = Booking(admin_id=self.admin.id, customer_id=self.customer.id, datetime=datetime.utcnow(), status='confirmed') # Note: status is confirmed!
        db.session.add(booking)
        db.session.commit()
        
        msg = AutoMessageSend(
            admin_id=self.admin.id,
            booking_id=booking.id,
            message_type='batch_reminder',
            scheduled_at=datetime.utcnow() - timedelta(minutes=5), # In the past
            status='pending',
            content_snapshot=json.dumps({"status_filter": "attesa", "template_name": "test"})
        )
        db.session.add(msg)
        db.session.commit()

        # 2. Run queue processor
        WhatsAppService.process_queue()

        # 3. Verify it was skipped because status is 'confirmed' not 'attesa'
        db.session.refresh(msg)
        self.assertEqual(msg.status, 'sent') # Marked as sent to avoid retry
        self.assertTrue("Skipped: Status mismatch" in msg.failure_reason)
        mock_send.assert_not_called()

        # 4. Now test with matching status
        booking.status = 'attesa'
        db.session.commit()
        
        msg2 = AutoMessageSend(
            admin_id=self.admin.id,
            booking_id=booking.id,
            message_type='batch_reminder',
            scheduled_at=datetime.utcnow() - timedelta(minutes=5),
            status='pending',
            content_snapshot=json.dumps({"status_filter": "attesa", "template_name": "test"})
        )
        db.session.add(msg2)
        db.session.commit()
        
        WhatsAppService.process_queue()
        db.session.refresh(msg2)
        
        self.assertEqual(msg2.status, 'sent')
        self.assertIsNone(msg2.failure_reason)
        mock_send.assert_called_once()
        
        # Verify booking status changed to reminder_sent
        db.session.refresh(booking)
        self.assertEqual(booking.status, 'reminder_sent')

if __name__ == '__main__':
    unittest.main()