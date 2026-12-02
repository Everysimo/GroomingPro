import unittest
from unittest.mock import MagicMock, patch
import json
from datetime import datetime, timedelta
import pytz
from app import create_app, db
from config import TestingConfig
from app.models.booking import Booking
from app.models.customer import Customer
from app.models.admin import Admin
from flask_jwt_extended import create_access_token

class TestBatchAPIIntegration(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestingConfig)
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        self.client = self.app.test_client()

        # Create Admin User
        self.admin = Admin(username='admin', email='admin@example.com')
        self.admin.set_password('password')
        db.session.add(self.admin)
        db.session.commit()
        
        # Create Access Token
        self.token = create_access_token(identity=self.admin.id)
        self.headers = {'Authorization': f'Bearer {self.token}'}

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.services.whatsapp_service.WhatsAppService.send_template_reminder')
    def test_trigger_batch_reminder_endpoint(self, mock_send_whatsapp):
        """
        Test the manual batch trigger endpoint via API.
        """
        # Create Customer
        customer = Customer(name="Test API User", phone="1234567890", email="api@test.com")
        db.session.add(customer)
        db.session.commit()

        # Create Booking for Today (should be picked up)
        # Note: The endpoint logic might use specific start/end dates provided in payload 
        # or default to today/tomorrow. Let's check the route implementation logic.
        # Assuming it processes 'attesa' bookings in the provided range.
        
        today = datetime.now().date()
        booking_time = datetime.combine(today, datetime.min.time()) + timedelta(hours=12)
        
        b1 = Booking(
            admin_id=self.admin.id,
            customer_id=customer.id,
            datetime=booking_time,
            status='attesa'
        )
        db.session.add(b1)
        db.session.commit()

        # Mock success
        mock_send_whatsapp.return_value = {'messages': [{'id': 'msg_123'}]}

        # Call Endpoint
        # Payload usually expects start_date and end_date strings
        payload = {
            'start_date': today.strftime('%Y-%m-%d'),
            'end_date': (today + timedelta(days=1)).strftime('%Y-%m-%d'),
            'template_name': 'booking_reminder'
        }
        
        response = self.client.post(
            '/api/auto-messages/trigger-batch-reminder',
            json=payload,
            headers=self.headers
        )

        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        
        self.assertIn('processed', data)
        self.assertIn('success', data)
        self.assertEqual(data['success'], 1)
        
        # Verify status update in DB
        db.session.refresh(b1)
        self.assertEqual(b1.status, 'reminder_sent')

    @patch('smtplib.SMTP')
    def test_real_email_service_rendering(self, mock_smtp):
        """
        Test that EmailService correctly renders templates and calls SMTP.
        We mock smtplib but use the real EmailService logic.
        """
        from app.services.email_service import EmailService
        self.app.config['MAIL_SERVER'] = 'smtp.example.com'
        self.app.config['MAIL_PORT'] = 587
        self.app.config['MAIL_USE_TLS'] = True
        self.app.config['MAIL_USE_SSL'] = False
        self.app.config['MAIL_USERNAME'] = 'test@example.com'
        self.app.config['MAIL_PASSWORD'] = 'testpass'
        
        # Setup mock SMTP instance
        instance = mock_smtp.return_value
        instance.sendmail.return_value = {}
        
        # Prepare context
        results = {
            "total_found": 10,
            "processed": 10,
            "success": 9,
            "failed": 1,
            "details": [
                {"booking_id": 1, "status": "failed", "error": "Test Error"}
            ]
        }
        
        # Patch threading.Thread to run synchronously
        with patch('threading.Thread') as MockThread:
            def run_target(*args, **kwargs):
                # This function mimics the Thread constructor
                # It captures target and args, and returns a mock object with a start method that runs target
                target = kwargs.get('target')
                t_args = kwargs.get('args', ())
                
                mock_thread_instance = MagicMock()
                mock_thread_instance.start.side_effect = lambda: target(*t_args)
                return mock_thread_instance
            
            MockThread.side_effect = run_target
            
            success = EmailService.send_email(
                subject="Test Batch Report",
                recipients=["test@example.com"],
                template_name="batch_report",
                date="2023-10-25",
                results=results,
                generated_at="2023-10-25 10:00:00"
            )
            
            self.assertTrue(success)
            
            # Check if SMTP was called
            self.assertTrue(mock_smtp.called)
            instance.sendmail.assert_called()
            
            # Verify content of email (args[2] of sendmail)
            call_args = instance.sendmail.call_args
            msg_content = call_args[0][2]
            self.assertIn("Daily Batch Reminder Report", msg_content)
            self.assertIn("Test Error", msg_content) # From failed details
            self.assertIn("Total Found", msg_content)

if __name__ == '__main__':
    unittest.main()
