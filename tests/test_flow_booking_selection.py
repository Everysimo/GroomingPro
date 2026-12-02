import unittest
from unittest.mock import patch, MagicMock
from app import create_app, db
from app.models.booking import Booking
from app.models.customer import Customer
from app.services.flow_service import FlowService
from datetime import datetime

from config import LocalConfig

class TestConfig(LocalConfig):
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    TESTING = True

class TestFlowBookingSelection(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()

        # Create dummy data
        self.customer = Customer(name="Test User", phone="1234567890", status="active")
        db.session.add(self.customer)
        db.session.commit()

        self.booking = Booking(
            customer_id=self.customer.id,
            datetime=datetime.utcnow(),
            status='pending',
            total_price=50.0
        )
        db.session.add(self.booking)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    @patch('app.services.flow_service.socketio.emit')
    @patch('app.services.flow_service.WebhookService.notify_cancellation')
    def test_process_booking_selection_confirm(self, mock_notify, mock_emit):
        payload = {
            "selection": "0_Confermo",
            "booking_id": str(self.booking.id)
        }

        response = FlowService._process_booking_selection(payload)

        # Reload booking
        updated_booking = Booking.query.get(self.booking.id)

        # Assertions
        self.assertEqual(updated_booking.status, 'confirmed')
        self.assertEqual(response['screen'], "BOOKING_RESULT")
        self.assertIn("confermata", response['data']['message'])
        
        # Verify socket emit
        mock_emit.assert_called()

    @patch('app.services.flow_service.socketio.emit')
    @patch('app.services.flow_service.WebhookService.notify_cancellation')
    def test_process_booking_selection_cancel(self, mock_notify, mock_emit):
        payload = {
            "selection": "1_Disdico",
            "booking_id": str(self.booking.id)
        }

        response = FlowService._process_booking_selection(payload)

        updated_booking = Booking.query.get(self.booking.id)

        self.assertEqual(updated_booking.status, 'cancelled')
        self.assertEqual(response['screen'], "BOOKING_RESULT")
        self.assertIn("disdetta", response['data']['message'])
        
        # Verify webhook
        mock_notify.assert_called_with(updated_booking)

    def test_process_booking_selection_invalid_id(self):
        payload = {
            "selection": "0_Confermo",
            "booking_id": "9999"
        }

        response = FlowService._process_booking_selection(payload)

        self.assertEqual(response['screen'], "BOOKING_RESULT")
        self.assertIn("Prenotazione non trovata", response['data']['message'])

if __name__ == '__main__':
    unittest.main()
