import unittest
import sys
import os

# Add project root to path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from unittest.mock import patch, MagicMock
from app import create_app, db
from app.models.admin import Admin
from app.models.audit_log import AuditLog
from config import Config
import json
from datetime import datetime, timedelta

class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    RATELIMIT_ENABLED = False  # Disable rate limiter for tests
    WTF_CSRF_ENABLED = False

class PasswordResetTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        self.client = self.app.test_client()

        # Create a test user
        self.user = Admin(username='testuser', email='test@example.com')
        self.user.set_password('OldPassword1!')
        db.session.add(self.user)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.services.email_service.EmailService.send_reset_password_code')
    def test_forgot_password_flow(self, mock_send_email):
        # 1. Request Password Reset
        response = self.client.post('/api/auth/forgot-password', json={
            'email': 'test@example.com'
        })
        self.assertEqual(response.status_code, 200)
        self.assertIn('riceverai un codice', response.get_json()['msg'])

        # Verify token generated
        user = Admin.query.filter_by(email='test@example.com').first()
        self.assertIsNotNone(user.reset_token)
        self.assertIsNotNone(user.reset_token_expiry)
        
        # Verify email sent
        mock_send_email.assert_called_once()
        token = user.reset_token

        # Verify Audit Log
        log = AuditLog.query.filter_by(action='FORGOT_PASSWORD_REQUEST').first()
        self.assertIsNotNone(log)
        self.assertIn('test@example.com', log.details)

        # 2. Reset Password with VALID token
        new_password = 'NewPassword1!'
        response = self.client.post('/api/auth/reset-password', json={
            'email': 'test@example.com',
            'token': token,
            'new_password': new_password
        })
        self.assertEqual(response.status_code, 200)
        self.assertIn('Password aggiornata', response.get_json()['msg'])

        # Verify password changed
        user = Admin.query.filter_by(email='test@example.com').first()
        self.assertTrue(user.check_password(new_password))
        self.assertIsNone(user.reset_token)

        # Verify Audit Log for success
        log = AuditLog.query.filter_by(action='RESET_PASSWORD_SUCCESS').first()
        self.assertIsNotNone(log)
        self.assertEqual(log.user_id, user.id)

    def test_reset_password_invalid_token(self):
        response = self.client.post('/api/auth/reset-password', json={
            'email': 'test@example.com',
            'token': '000000',
            'new_password': 'NewPassword1!'
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn('Codice non valido', response.get_json()['msg'])
        
        # Verify Audit Log for failure
        log = AuditLog.query.filter_by(action='RESET_PASSWORD_FAILED').first()
        self.assertIsNotNone(log)
        self.assertIn('Invalid token', log.details)

    def test_password_validation(self):
        # Setup token
        self.user.reset_token = '123456'
        self.user.reset_token_expiry = datetime.utcnow() + timedelta(minutes=30)
        db.session.commit()

        # Weak password
        response = self.client.post('/api/auth/reset-password', json={
            'email': 'test@example.com',
            'token': '123456',
            'new_password': 'weak'
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn('requisiti di sicurezza', response.get_json()['msg'])

if __name__ == '__main__':
    unittest.main()
