import unittest
from app import create_app, db
from app.models.admin import Admin
import re

class PasswordValidationTestCase(unittest.TestCase):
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

    def test_valid_password(self):
        # Password valida: 8 char, 1 upper, 1 digit, 1 special
        response = self.client.post('/api/auth/register', json={
            'username': 'testuser',
            'email': 'test@example.com',
            'password': 'Password1!'
        })
        self.assertEqual(response.status_code, 201)

    def test_short_password(self):
        # Troppo corta
        response = self.client.post('/api/auth/register', json={
            'username': 'testuser2',
            'email': 'test2@example.com',
            'password': 'Pass1!'
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn('Almeno 8 caratteri', response.get_json()['msg'])

    def test_no_uppercase(self):
        # Manca maiuscola
        response = self.client.post('/api/auth/register', json={
            'username': 'testuser3',
            'email': 'test3@example.com',
            'password': 'password1!'
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn('Almeno una lettera maiuscola', response.get_json()['msg'])

    def test_no_digit(self):
        # Manca numero
        response = self.client.post('/api/auth/register', json={
            'username': 'testuser4',
            'email': 'test4@example.com',
            'password': 'Password!'
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn('Almeno un numero', response.get_json()['msg'])

    def test_no_special(self):
        # Manca speciale
        response = self.client.post('/api/auth/register', json={
            'username': 'testuser5',
            'email': 'test5@example.com',
            'password': 'Password1'
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn('Almeno un carattere speciale', response.get_json()['msg'])

    def test_multiple_errors(self):
        # Manca tutto (tranne lunghezza forse)
        response = self.client.post('/api/auth/register', json={
            'username': 'testuser6',
            'email': 'test6@example.com',
            'password': 'short'
        })
        self.assertEqual(response.status_code, 400)
        msg = response.get_json()['msg']
        self.assertIn('Almeno 8 caratteri', msg)
        self.assertIn('Almeno una lettera maiuscola', msg)
        self.assertIn('Almeno un numero', msg)
        self.assertIn('Almeno un carattere speciale', msg)

if __name__ == '__main__':
    unittest.main()
