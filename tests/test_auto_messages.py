import unittest
from datetime import datetime
from app import create_app, db
from config import Config
from app.models.admin import Admin
from app.models.auto_messages import AutoMessageSend, AutoMessageSettings

class AutoMessagesTestCase(unittest.TestCase):
    def setUp(self):
        class TestConfig(Config):
            SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
            TESTING = True
            WTF_CSRF_ENABLED = False
        self.app = create_app(config_class=TestConfig)
        self.client = self.app.test_client()

        self.ctx = self.app.app_context()
        self.ctx.push()

        db.create_all()

        # Create Admin
        self.admin = Admin(username='auto_admin', email='auto_admin@test.com')
        self.admin.set_password('StrongPass123')
        db.session.add(self.admin)
        db.session.commit()

        # Login
        res = self.client.post('/api/auth/login', json={
            'username': 'auto_admin',
            'password': 'StrongPass123'
        })
        self.assertEqual(res.status_code, 200)
        self.token = res.json['access_token']
        self.headers = {'Authorization': f'Bearer {self.token}'}

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def test_settings_and_crud(self):
        # Initial list (auto-create settings)
        res = self.client.get('/api/auto-messages', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertIn('serviceEnabled', res.json)
        self.assertIn('messages', res.json)
        self.assertEqual(res.json['messages'], [])

        # Toggle service
        res = self.client.put('/api/auto-messages/service', json={'enabled': False}, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['service_enabled'], False)
        self.assertEqual(res.json['quota_total'], 50)

        # Create message
        payload = {
            'title': 'Promemoria',
            'content': 'Ciao! Promemoria appuntamento.',
            'offset_minutes': 1440,
            'is_active': True
        }
        res = self.client.post('/api/auto-messages', json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 201)
        msg_id = res.json['id']
        self.assertEqual(res.json['content'], payload['content'])

        # Update message
        res = self.client.put(f'/api/auto-messages/{msg_id}', json={'is_active': False}, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['is_active'], False)

        # Delete message
        res = self.client.delete(f'/api/auto-messages/{msg_id}', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['ok'], True)

    def test_counters(self):
        # Ensure settings exist
        s = AutoMessageSettings(admin_id=self.admin.id, service_enabled=True, quota_total=50)
        db.session.add(s)
        db.session.commit()

        # Create two "sent" records for current month
        now = datetime.utcnow()
        send1 = AutoMessageSend(admin_id=self.admin.id, booking_id=1, scheduled_at=now, status='sent', sent_at=now)
        send2 = AutoMessageSend(admin_id=self.admin.id, booking_id=2, scheduled_at=now, status='sent', sent_at=now)
        db.session.add_all([send1, send2])
        db.session.commit()

        res = self.client.get('/api/auto-messages/counters', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['quotaTotal'], 50)
        self.assertEqual(res.json['sentCount'], 2)

if __name__ == '__main__':
    unittest.main()
