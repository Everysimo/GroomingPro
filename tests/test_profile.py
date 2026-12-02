import unittest
import json
import io
import os
from app import create_app, db
from app.models.admin import Admin
from app.models.store_settings import StoreSettings
from werkzeug.datastructures import FileStorage

class ProfileTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
        self.app.config['TESTING'] = True
        self.app.config['WTF_CSRF_ENABLED'] = False
        self.app.config['UPLOAD_FOLDER'] = os.path.join(os.getcwd(), 'tests', 'uploads')
        
        # Create upload folder if not exists
        if not os.path.exists(self.app.config['UPLOAD_FOLDER']):
            os.makedirs(self.app.config['UPLOAD_FOLDER'])
            
        self.client = self.app.test_client()
        self.ctx = self.app.app_context()
        self.ctx.push()
        
        db.create_all()
        
        # Create Admin
        self.admin = Admin(username='admin', email='admin@test.com')
        self.admin.set_password('Password123')
        db.session.add(self.admin)
        db.session.commit()
        
        # Login to get token
        res = self.client.post('/api/auth/login', json={
            'username': 'admin',
            'password': 'Password123'
        })
        
        if res.status_code == 200:
            self.token = res.json['access_token']
        else:
            # Fallback if route is different
            res = self.client.post('/auth/login', json={
                'username': 'admin',
                'password': 'Password123'
            })
            self.token = res.json['access_token']
            
        self.headers = {'Authorization': f'Bearer {self.token}'}

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()
        # Clean up uploads
        import shutil
        if os.path.exists(self.app.config['UPLOAD_FOLDER']):
            shutil.rmtree(self.app.config['UPLOAD_FOLDER'])

    def test_get_profile(self):
        res = self.client.get('/api/profile', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['username'], 'admin')
        self.assertEqual(res.json['email'], 'admin@test.com')

    def test_update_profile_success(self):
        data = {
            'username': 'newadmin',
            'email': 'new@test.com'
        }
        res = self.client.put('/api/profile', json=data, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['username'], 'newadmin')
        self.assertEqual(res.json['email'], 'new@test.com')
        
        # Verify in DB
        admin = Admin.query.get(self.admin.id)
        self.assertEqual(admin.username, 'newadmin')

    def test_update_profile_validation(self):
        # Invalid email
        res = self.client.put('/api/profile', json={'email': 'invalid-email'}, headers=self.headers)
        self.assertEqual(res.status_code, 400)
        
        # Weak password
        res = self.client.put('/api/profile', json={'password': 'weak'}, headers=self.headers)
        self.assertEqual(res.status_code, 400)

    def test_get_store_settings(self):
        # Should return default empty settings if not exists
        res = self.client.get('/api/store-settings', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertIsNotNone(res.json['id'])

    def test_update_store_settings_json(self):
        data = {
            'store_name': 'My Store',
            'store_phone': '123456'
        }
        res = self.client.put('/api/store-settings', json=data, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['store_name'], 'My Store')
        self.assertEqual(res.json['store_phone'], '123456')

    def test_update_store_settings_file(self):
        data = {
            'store_name': 'Store With Logo',
            'logo': (io.BytesIO(b"fake image data"), 'logo.png')
        }
        res = self.client.put('/api/store-settings', data=data, content_type='multipart/form-data', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['store_name'], 'Store With Logo')
        self.assertTrue('store_logo_url' in res.json)
        self.assertTrue(res.json['store_logo_url'].endswith('.png'))

if __name__ == '__main__':
    unittest.main()
