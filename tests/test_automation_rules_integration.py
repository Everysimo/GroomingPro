import unittest
from unittest.mock import patch, MagicMock
from app import create_app, db
from app.models.admin import Admin
from app.models.booking import Booking
from app.models.customer import Customer
from app.models.auto_messages import AutomationRule
from app.services.whatsapp_service import WhatsAppService
from config import LocalConfig

class TestConfig(LocalConfig):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True

class TestAutomationRulesIntegration(unittest.TestCase):
    def setUp(self):
        self.app = create_app(config_class=TestConfig)
        self.app_context = self.app.app_context()
        self.app_context.push()
        
        # Create tables
        db.create_all()
        
        # Create Admin
        self.admin = Admin(username="testadmin", email="test@example.com")
        self.admin.set_password("password")
        db.session.add(self.admin)
        db.session.commit()
        
        # Create Customer and Booking
        self.customer = Customer(name="Mario Rossi", phone="393331234567")
        db.session.add(self.customer)
        db.session.commit()
        
        from datetime import datetime
        self.booking = Booking(
            admin_id=self.admin.id,
            customer_id=self.customer.id,
            datetime=datetime.now(),
            status='confirmed'
        )
        db.session.add(self.booking)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def test_create_and_retrieve_rule(self):
        # Create Rule manually
        rule = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_created',
            template_name='custom_welcome_template',
            is_active=True
        )
        db.session.add(rule)
        db.session.commit()
        
        # Verify Service retrieval
        template_name = WhatsAppService._get_template_for_trigger(self.admin.id, 'booking_created')
        self.assertEqual(template_name, 'custom_welcome_template')
        
        # Verify fallback
        template_name_missing = WhatsAppService._get_template_for_trigger(self.admin.id, 'booking_updated')
        self.assertIsNone(template_name_missing)

    @patch('app.services.whatsapp_service.requests.post')
    def test_send_booking_created_uses_custom_template(self, mock_post):
        # Setup Rule
        rule = AutomationRule(
            admin_id=self.admin.id,
            trigger_type='booking_created',
            template_name='custom_welcome_template',
            is_active=True
        )
        db.session.add(rule)
        db.session.commit()
        
        # Mock Response
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"messages": [{"id": "wamid.test"}]}
        mock_post.return_value = mock_response
        
        # Call Service
        WhatsAppService.send_booking_created_template(self.booking)
        
        # Verify Call Args
        args, kwargs = mock_post.call_args
        json_body = kwargs['json']
        
        self.assertEqual(json_body['template']['name'], 'custom_welcome_template')
        self.assertEqual(json_body['to'], '393331234567')

if __name__ == '__main__':
    unittest.main()
