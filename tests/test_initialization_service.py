import unittest
from app import create_app, db
from app.models.admin import Admin
from app.models.animal import AnimalType, Size, CoatType
from app.models.service import Service
from app.models.schedule import WorkingDay, TimeSlot
from app.models.auto_messages import AutomationRule

class InitializationServiceTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.config['TESTING'] = True
        self.app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
        self.client = self.app.test_client()
        
        with self.app.app_context():
            db.create_all()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def test_user_registration_initializes_data(self):
        """Test that registering a new user automatically seeds default data."""
        # Register a new user
        response = self.client.post('/api/auth/register', json={
            'username': 'newuser',
            'email': 'newuser@example.com',
            'password': 'Password1!'
        })
        self.assertEqual(response.status_code, 201)
        
        with self.app.app_context():
            admin = Admin.query.filter_by(username='newuser').first()
            self.assertIsNotNone(admin)
            admin_id = admin.id

            # Verify Animal Types
            animal_types = AnimalType.query.filter_by(admin_id=admin_id).all()
            self.assertTrue(len(animal_types) >= 5, f"Expected at least 5 animal types, got {len(animal_types)}")
            names = [at.name for at in animal_types]
            self.assertIn("Cane", names)
            self.assertIn("Gatto", names)
            self.assertIn("Coniglio", names)

            # Verify Services
            services = Service.query.filter_by(admin_id=admin_id).all()
            self.assertTrue(len(services) >= 8, f"Expected at least 8 services, got {len(services)}")
            service_names = [s.name for s in services]
            self.assertIn("Toelettatura Completa", service_names)
            
            # Verify Sizes
            sizes = Size.query.filter_by(admin_id=admin_id).all()
            self.assertTrue(len(sizes) >= 4, f"Expected at least 4 sizes, got {len(sizes)}")
            size_names = [s.name for s in sizes]
            self.assertIn("Media", size_names)
            
            # Verify Coat Types
            coat_types = CoatType.query.filter_by(admin_id=admin_id).all()
            self.assertTrue(len(coat_types) >= 3, f"Expected at least 3 coat types, got {len(coat_types)}")
            coat_names = [c.name for c in coat_types]
            self.assertIn("Corto", coat_names)
            
            # Verify Working Days
            working_days = WorkingDay.query.filter_by(admin_id=admin_id).all()
            self.assertEqual(len(working_days), 7, "Should have 7 working days records")
            
            # Verify Automation Rules
            rules = AutomationRule.query.filter_by(admin_id=admin_id).all()
            self.assertTrue(len(rules) > 0, "Should have automation rules")

    def test_service_isolation(self):
        """Test that services are isolated between admins."""
        # Create Admin 1
        self.client.post('/api/auth/register', json={
            'username': 'admin1',
            'email': 'admin1@example.com',
            'password': 'Password1!'
        })
        
        # Create Admin 2
        self.client.post('/api/auth/register', json={
            'username': 'admin2',
            'email': 'admin2@example.com',
            'password': 'Password1!'
        })
        
        with self.app.app_context():
            admin1 = Admin.query.filter_by(username='admin1').first()
            admin2 = Admin.query.filter_by(username='admin2').first()
            
            # Verify they have their own copies of "Toelettatura Completa"
            s1 = Service.query.filter_by(admin_id=admin1.id, name="Toelettatura Completa").first()
            s2 = Service.query.filter_by(admin_id=admin2.id, name="Toelettatura Completa").first()
            
            self.assertIsNotNone(s1)
            self.assertIsNotNone(s2)
            self.assertNotEqual(s1.id, s2.id)
            
            # Modify Admin 1's service
            s1.base_price = 999.0
            db.session.commit()
            
            # Verify Admin 2's service is unchanged
            db.session.refresh(s2)
            self.assertEqual(s2.base_price, 40.0) # Default price

if __name__ == '__main__':
    unittest.main()
