import unittest
from unittest.mock import patch, MagicMock
from app.services.email_service import EmailService
from app import create_app

class TestEmailService(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.ctx = self.app.app_context()
        self.ctx.push()

    def tearDown(self):
        self.ctx.pop()

    @patch('app.services.email_service.render_template')
    @patch('app.services.email_service.threading.Thread')
    def test_send_email_valid_address(self, mock_thread, mock_render):
        # Setup
        mock_render.return_value = "<html></html>"
        
        # Test simple address
        result = EmailService.send_email(
            subject="Test",
            recipients="test@example.com",
            template_name="generic"
        )
        self.assertTrue(result)
        mock_thread.assert_called_once()
        
    @patch('app.services.email_service.render_template')
    @patch('app.services.email_service.threading.Thread')
    def test_send_email_name_address_format(self, mock_thread, mock_render):
        # Setup
        mock_render.return_value = "<html></html>"
        
        # Test "Name <email>" format
        result = EmailService.send_email(
            subject="Test",
            recipients="Test User <test@example.com>",
            template_name="generic"
        )
        self.assertTrue(result)
        
        # Verify that the thread was started with the extracted email
        # The args to target function are: (app, subject, recipients, html_body, text_body, admin_id)
        call_args = mock_thread.call_args[1]
        args = call_args['args']
        recipients_arg = args[2]
        self.assertEqual(recipients_arg, ['test@example.com'])

    @patch('app.services.email_service.render_template')
    def test_send_email_invalid_address(self, mock_render):
        # Test invalid address
        result = EmailService.send_email(
            subject="Test",
            recipients="invalid-email",
            template_name="generic"
        )
        self.assertFalse(result)

if __name__ == '__main__':
    unittest.main()
