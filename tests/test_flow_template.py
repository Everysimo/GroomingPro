import unittest
import json
from unittest.mock import patch, MagicMock
from app import create_app, db
from app.models.admin import Admin
from app.models.booking import Booking
from app.models.customer import Customer
from app.models.auto_messages import AutoMessageSettings
from flask_jwt_extended import create_access_token
from datetime import datetime
from config import Config

class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    WTF_CSRF_ENABLED = False
    WHATSAPP_PHONE_NUMBER_ID = 'test_phone_id'
    WHATSAPP_ACCESS_TOKEN = 'test_token'
    WHATSAPP_BUSINESS_ACCOUNT_ID = 'test_waba_id'

class TestFlowTemplate(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        
        # Create Admin
        self.admin = Admin(username="testadmin", email="test@example.com")
        self.admin.set_password("password")
        db.session.add(self.admin)
        db.session.commit()
        
        # Settings
        settings = AutoMessageSettings(admin_id=self.admin.id, service_enabled=True)
        db.session.add(settings)
        
        # Create Customer and Booking for context
        self.customer = Customer(name="Test Customer", phone="393331234567")
        db.session.add(self.customer)
        db.session.commit()
        
        self.booking = Booking(
            customer_id=self.customer.id,
            admin_id=self.admin.id,
            datetime=datetime.utcnow(),
            status='confirmed'
        )
        db.session.add(self.booking)
        db.session.commit()
        
        self.token = create_access_token(identity=self.admin.id)
        self.headers = {'Authorization': f'Bearer {self.token}'}

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.services.whatsapp_service.requests.post')
    def test_send_flow_template(self, mock_post):
        # Mock successful response from WhatsApp API
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"messages": [{"id": "wamid.test"}]}
        mock_post.return_value = mock_response
        
        # Define payload with flow actions
        payload = {
            "phone": "3331234567",
            "content": "test_content_ignored", 
            "template_name": "flow_test_template",
            "template_language": "it",
            "flow_actions": {
                "0": {
                    "flow_token": "TEST_TOKEN_123",
                    "flow_action_data": {
                        "screen": "INIT", 
                        "data": "123",
                        "custom_param": "value"
                    }
                }
            }
        }
        
        client = self.app.test_client()
        response = client.post('/api/auto-messages/test', json=payload, headers=self.headers)
        
        # Assertions
        self.assertEqual(response.status_code, 200, f"Response: {response.json}")
        
        # Verify calls
        mock_post.assert_called_once()
        args, kwargs = mock_post.call_args
        
        # Extract sent JSON payload
        sent_payload = kwargs['json']
        
        self.assertEqual(sent_payload['template']['name'], "flow_test_template")
        self.assertEqual(sent_payload['template']['language']['code'], "it")
        
        components = sent_payload['template']['components']
        
        # Verify component structure
        self.assertEqual(len(components), 1)
        button_comp = components[0]
        
        self.assertEqual(button_comp['type'], 'button')
        self.assertEqual(button_comp['sub_type'], 'flow')
        self.assertEqual(button_comp['index'], '0')
        
        # Verify parameters
        params = button_comp['parameters']
        self.assertEqual(len(params), 1)
        self.assertEqual(params[0]['type'], 'action')
        
        action = params[0]['action']
        self.assertEqual(action['flow_token'], 'TEST_TOKEN_123')
        
        # Verify flow_action_data
        flow_data = action['flow_action_data']
        self.assertEqual(flow_data['screen'], 'INIT')
        self.assertEqual(flow_data['data'], '123')
        self.assertEqual(flow_data['custom_param'], 'value')
        
        # Check if booking_id was automatically added
        self.assertEqual(flow_data['booking_id'], str(self.booking.id))

if __name__ == '__main__':
    unittest.main()
