import unittest
from app import create_app, db
from config import LocalConfig
from app.models.admin import Admin
from app.models.booking import Booking
from app.models.customer import Customer
from app.models.auto_messages import AutomationRule
from app.services.whatsapp_service import WhatsAppService
from datetime import datetime, timedelta
import json
from unittest.mock import patch, MagicMock

class TestConfig(LocalConfig):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'

class TestDynamicAutomation(unittest.TestCase):
    def setUp(self):
        self.app = create_app(config_class=TestConfig)
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        
        # Create Admin
        self.admin = Admin(username='testadmin', email='test@test.com')
        self.admin.set_password('password')
        db.session.add(self.admin)
        db.session.commit()
        
        # Create Customer
        self.customer = Customer(name='Test Customer', phone='393331234567', whatsapp_id='393331234567')
        db.session.add(self.customer)
        db.session.commit()
        
        # Create Booking
        self.booking = Booking(
            admin_id=self.admin.id,
            customer_id=self.customer.id,
            datetime=datetime.utcnow() + timedelta(days=1),
            status='confirmed'
            # duration_minutes removed (property)
        )
        db.session.add(self.booking)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.services.whatsapp_service.requests.post')
    def test_booking_created_rule_exists(self, mock_post):
        # 1. Create Rule
        rule = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_created',
            template_name='booking_created_custom',
            is_active=True
        )
        db.session.add(rule)
        db.session.commit()
        
        # Mock API Response
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"messages": [{"id": "wamid.123"}]}
        mock_post.return_value = mock_response
        
        # 2. Trigger Send
        result = WhatsAppService.send_booking_created_template(self.booking)
        
        # 3. Verify
        self.assertTrue(result)
        # Verify payload uses custom template name
        args, kwargs = mock_post.call_args
        payload = kwargs['json']
        self.assertEqual(payload['template']['name'], 'booking_created_custom')

    @patch('app.services.whatsapp_service.requests.post')
    def test_booking_created_no_rule(self, mock_post):
        # 1. Ensure NO rules exist
        AutomationRule.query.delete()
        db.session.commit()
        
        # 2. Trigger Send
        # Should return False and NOT call API
        with self.assertLogs(logger=self.app.logger.name, level='WARNING') as cm:
            result = WhatsAppService.send_booking_created_template(self.booking)
        
        self.assertFalse(result)
        mock_post.assert_not_called()
        self.assertTrue(any("No automation rule found for 'booking_created'" in output for output in cm.output))

    @patch('app.services.whatsapp_service.requests.post')
    def test_booking_reminder_scheduler_logic(self, mock_post):
        # This test simulates what the scheduler calls: _process_rule_reminder logic
        # But here we test the Service call behavior when rule exists
        
        # 1. Create Reminder Rule
        rule = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_reminder',
            template_name='booking_reminder_custom',
            trigger_config=json.dumps({"offset_minutes": 60}),
            is_active=True
        )
        db.session.add(rule)
        db.session.commit()
        
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"messages": [{"id": "wamid.123"}]}
        mock_post.return_value = mock_response
        
        # 2. Call Service
        # Note: scheduler calls send_template_reminder with explicit template_name from rule
        # But let's test if we call it without template_name, does it pick it up?
        result = WhatsAppService.send_template_reminder(self.booking)
        
        # 3. Verify
        # It should return a dict or True (based on implementation)
        # Implementation returns response_data (dict) on success
        self.assertIsInstance(result, dict)
        
        args, kwargs = mock_post.call_args
        payload = kwargs['json']
        self.assertEqual(payload['template']['name'], 'booking_reminder_custom')

    @patch('app.services.whatsapp_service.requests.post')
    def test_booking_confirmation_no_text_fallback(self, mock_post):
        # Ensure that send_booking_confirmation does NOT fall back to text if template fails
        
        # 1. No rules
        AutomationRule.query.delete()
        db.session.commit()
        
        # 2. Call
        with self.assertLogs(logger=self.app.logger.name, level='WARNING') as cm:
            result = WhatsAppService.send_booking_confirmation(self.booking)
            
        self.assertFalse(result)
        # Should verify that we did NOT call send_text_message (which calls API with type='text')
        # Since we mocked requests.post, we can check calls.
        mock_post.assert_not_called()
        
        self.assertTrue(any("Template send failed. No fallback available" in output for output in cm.output))

if __name__ == '__main__':
    unittest.main()
