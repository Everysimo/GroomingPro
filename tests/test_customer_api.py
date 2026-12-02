import unittest
from unittest.mock import patch, MagicMock
from app import create_app, db, socketio
from app.models.customer import Customer
from config import Config

class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    WTF_CSRF_ENABLED = False

class TestCustomerAPI(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        self.client = self.app.test_client()

        # Create admin and token
        from app.models.admin import Admin
        admin = Admin(username='admin', email='admin@test.com')
        admin.set_password('password')
        db.session.add(admin)
        db.session.commit()
        
        # Get token
        response = self.client.post('/api/auth/login', json={
            'username': 'admin',
            'password': 'password'
        })
        self.token = response.get_json()['access_token']
        self.headers = {'Authorization': f'Bearer {self.token}'}

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.api.routes.socketio.emit')
    def test_create_customer_emits_socket(self, mock_emit):
        data = {
            'name': 'Test Client',
            'phone': '1234567890',
            'email': 'test@client.com',
            'status': 'New Client'
        }
        response = self.client.post('/api/admin/customers', json=data, headers=self.headers)
        self.assertEqual(response.status_code, 201)
        
        # Verify DB
        customer = Customer.query.filter_by(phone='1234567890').first()
        self.assertIsNotNone(customer)
        self.assertEqual(customer.name, 'Test Client')
        self.assertEqual(customer.status, 'New Client')
        
        # Verify Socket Emit
        mock_emit.assert_called_with('new_customer', customer.to_dict())

    def test_get_customers_filtering(self):
        # Create customers
        c1 = Customer(name="Active Guy", phone="111", status="Active")
        c2 = Customer(name="New Guy", phone="222", status="New Client")
        db.session.add_all([c1, c2])
        db.session.commit()
        
        response = self.client.get('/api/admin/customers', headers=self.headers)
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(len(data), 2)
        
        # Verify we get "New Client" status correctly
        new_guy = next(c for c in data if c['name'] == "New Guy")
        self.assertEqual(new_guy['status'], "New Client")

if __name__ == '__main__':
    unittest.main()
