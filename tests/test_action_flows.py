
import unittest
from unittest.mock import MagicMock, patch
from datetime import datetime, timedelta
from app import create_app, db
from app.models.booking import Booking, BookingStatusLog
from app.models.auto_messages import AutomationRule, AutoMessageSend
from app.services.whatsapp_service import WhatsAppService
from app.services.booking_service import BookingService
import json

class TestActionFlows(unittest.TestCase):
    def setUp(self):
        self.app = create_app('config.LocalConfig')
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()

        # Create Admin
        from app.models.admin import Admin
        self.admin = Admin(username='testadmin', email='test@test.com')
        self.admin.set_password('password')
        db.session.add(self.admin)
        db.session.commit()

        # Create Customer
        from app.models.customer import Customer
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

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.services.whatsapp_service.requests.post')
    def test_booking_created_flow(self, mock_post):
        """Test that booking_created uses flow template and it language if configured."""
        # 1. Configure Rule
        rule = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_created',
            template_name='booking_created_flow',
            is_active=True
        )
        db.session.add(rule)
        db.session.commit()

        # Mock API response
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"messages": [{"id": "wamid.test"}]}
        mock_post.return_value = mock_response

        # 2. Call Service directly (simulating create_booking route)
        WhatsAppService.send_booking_created_template(self.booking)

        # 3. Verify
        args, kwargs = mock_post.call_args
        payload = kwargs['json']
        
        self.assertEqual(payload['template']['name'], 'booking_created_flow')
        self.assertEqual(payload['template']['language']['code'], 'it')
        
        # Check for flow button
        components = payload['template']['components']
        button = next((c for c in components if c.get('type') == 'button' and c.get('sub_type') == 'flow'), None)
        self.assertIsNotNone(button, "Flow button should be present")
        self.assertEqual(button['parameters'][0]['action']['flow_token'], f"booking_{self.booking.id}")

    @patch('app.services.whatsapp_service.requests.post')
    def test_booking_updated_flow(self, mock_post):
        """Test that booking_updated uses flow template and it language if configured."""
        # 1. Configure Rule
        rule = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_updated',
            template_name='booking_updated_flow',
            is_active=True
        )
        db.session.add(rule)
        db.session.commit()

        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"messages": [{"id": "wamid.test"}]}
        mock_post.return_value = mock_response

        # 2. Call Service
        WhatsAppService.send_booking_updated_template(self.booking)

        # 3. Verify
        args, kwargs = mock_post.call_args
        payload = kwargs['json']
        
        self.assertEqual(payload['template']['name'], 'booking_updated_flow')
        self.assertEqual(payload['template']['language']['code'], 'it')
        
        # Check for flow button
        components = payload['template']['components']
        button = next((c for c in components if c.get('type') == 'button' and c.get('sub_type') == 'flow'), None)
        self.assertIsNotNone(button)

    @patch('app.services.whatsapp_service.WhatsAppService.queue_message')
    def test_cancellation_duplication_prevention(self, mock_queue):
        """Test that BookingService handles cancellation and we don't have double queues."""
        # 1. Configure Rule
        rule = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_cancelled',
            template_name='booking_cancelled',
            is_active=True
        )
        db.session.add(rule)
        db.session.commit()

        # 2. Call BookingService.update_status
        BookingService.update_status(self.booking, 'cancelled', user_id=self.admin.id, reason="Test Cancel")

        # 3. Verify queue_message called ONCE
        mock_queue.assert_called_once_with(self.booking, 'booking_cancelled')
        
        # Verify status updated
        self.assertEqual(self.booking.status, 'cancelled')

if __name__ == '__main__':
    unittest.main()
