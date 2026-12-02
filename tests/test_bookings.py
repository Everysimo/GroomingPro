import unittest
import json
import uuid
from app import create_app, db
from app.models.admin import Admin
from app.models.customer import Customer
from app.models.booking import Booking, BookingAnimal, BookingService
from app.models.animal import Animal
from config import TestingConfig
from datetime import datetime, timedelta

class BookingTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestingConfig)
        self.app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
        self.app.config['TESTING'] = True
        self.app.config['WTF_CSRF_ENABLED'] = False
        self.client = self.app.test_client()
        
        self.ctx = self.app.app_context()
        self.ctx.push()
        
        db.create_all()
        
        # Create Admin with unique username to avoid collisions in shared memory state (if any)
        self.username = f'admin_{uuid.uuid4().hex[:8]}'
        self.admin = Admin(username=self.username, email=f'{self.username}@test.com')
        self.admin.set_password('password')
        db.session.add(self.admin)
        db.session.flush()
        
        # Create Customer
        self.customer = Customer(admin_id=self.admin.id, name='Test Customer', phone='1234567890')
        db.session.add(self.customer)
        db.session.flush()
        
        # Create Animal
        self.animal = Animal(name='Fido', customer_id=self.customer.id, animal_type_id=1, size_id=1, coat_type_id=1, is_active=True)
        db.session.add(self.animal)
        
        db.session.commit()
        
        # Login
        res = self.client.post('/api/auth/login', json={
            'username': self.username,
            'password': 'password'
        })
        if res.status_code != 200:
             # Try without /api prefix just in case
             res = self.client.post('/auth/login', json={
                'username': self.username,
                'password': 'password'
            })
             
        self.token = res.json['access_token']
        self.headers = {'Authorization': f'Bearer {self.token}'}

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def create_booking_helper(self):
        tomorrow = (datetime.utcnow() + timedelta(days=1)).strftime('%Y-%m-%d')
        data = {
            'customer_id': self.customer.id,
            'animal_id': self.animal.id,
            'date': tomorrow,
            'time': '10:00',
            'duration': 60,
            'price': 50.0,
            'service_ids': []
        }
        res = self.client.post('/admin/bookings', json=data, headers=self.headers)
        self.assertEqual(res.status_code, 201)
        return res.json['id']

    def test_create_booking(self):
        self.create_booking_helper()

    def test_update_booking_move(self):
        booking_id = self.create_booking_helper()
        
        next_day = (datetime.utcnow() + timedelta(days=2)).strftime('%Y-%m-%d')
        move_data = {
            'date': next_day,
            'time': '14:00',
            'duration_minutes': 60,
            'flow_token': f'booking_{booking_id}'
        }
        res = self.client.patch(f'/admin/bookings/{booking_id}', json=move_data, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        
        # Verify in DB
        booking = Booking.query.get(booking_id)
        self.assertEqual(booking.datetime.strftime('%Y-%m-%d %H:%M'), f'{next_day} 14:00')

    def test_update_booking_resize(self):
        booking_id = self.create_booking_helper()
        
        # Resize duration
        resize_data = {
            'duration_minutes': 90,
            'flow_token': f'booking_{booking_id}'
        }
        res = self.client.patch(f'/admin/bookings/{booking_id}', json=resize_data, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        
        # Verify in DB
        booking = Booking.query.get(booking_id)
        self.assertEqual(booking.duration_minutes, 90)
        
        # Verify BookingAnimal updated
        ba = BookingAnimal.query.filter_by(booking_id=booking_id).first()
        self.assertEqual(ba.duration_minutes, 90)

if __name__ == '__main__':
    unittest.main()
