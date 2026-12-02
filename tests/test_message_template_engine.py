import unittest
from datetime import datetime
from unittest.mock import MagicMock
from app.services.message_template_engine import MessageTemplateEngine

class TestMessageTemplateEngine(unittest.TestCase):

    def setUp(self):
        self.engine = MessageTemplateEngine()
        
        # Mock Booking and related objects
        self.mock_booking = MagicMock()
        self.mock_booking.id = 123
        self.mock_booking.datetime = datetime(2023, 10, 25, 14, 30) # 25/10/2023 14:30
        self.mock_booking.total_price = 50.00
        self.mock_booking.notes = "Cliente abituale"
        
        # Mock Customer
        self.mock_customer = MagicMock()
        self.mock_customer.name = "Mario Rossi"
        self.mock_customer.phone = "3331234567"
        self.mock_customer.email = "mario@example.com"
        self.mock_booking.customer = self.mock_customer
        
        # Mock Services
        self.mock_service1 = MagicMock()
        self.mock_service1.service.name = "Taglio"
        self.mock_service2 = MagicMock()
        self.mock_service2.service.name = "Lavaggio"
        self.mock_booking.booking_services = [self.mock_service1, self.mock_service2]
        
        # Mock Animals
        self.mock_animal1 = MagicMock()
        self.mock_animal1.animal.name = "Fido"
        self.mock_booking.booking_animals = [self.mock_animal1]

    def test_render_basic(self):
        template = "Ciao {nome_cliente}, il tuo appuntamento è il {data_prenotazione} alle {ora_prenotazione}."
        result = self.engine.render(template, self.mock_booking)
        expected = "Ciao Mario Rossi, il tuo appuntamento è il 25/10/2023 alle 14:30."
        self.assertEqual(result, expected)

    def test_render_services_and_total(self):
        template = "Servizi: {servizi}. Totale: {totale}."
        result = self.engine.render(template, self.mock_booking)
        expected = "Servizi: Taglio, Lavaggio. Totale: 50.00€."
        self.assertEqual(result, expected)

    def test_render_missing_optional_fields(self):
        # Remove optional fields
        self.mock_booking.notes = None
        self.mock_booking.total_price = None
        self.mock_customer.email = None
        
        template = "Note: {note}, Email: {email_cliente}, Prezzo: {totale}"
        result = self.engine.render(template, self.mock_booking)
        
        # Check defaults
        self.assertIn("Note: ", result) # empty string
        self.assertIn("Email: ", result) # empty string
        self.assertIn("Prezzo: 0.00€", result) # default format

    def test_render_unknown_placeholder(self):
        template = "Ciao {sconosciuto}, come stai?"
        result = self.engine.render(template, self.mock_booking)
        # Should return the placeholder key inside brackets or similar based on SafeDict
        self.assertIn("[sconosciuto]", result)

    def test_validate_booking_missing(self):
        with self.assertRaises(ValueError):
            self.engine.render("test", None)

    def test_validate_booking_no_customer(self):
        self.mock_booking.customer = None
        with self.assertRaises(ValueError):
            self.engine.render("test", self.mock_booking)

    def test_get_available_placeholders(self):
        placeholders = self.engine.get_available_placeholders()
        self.assertIn('{nome_cliente}', placeholders)
        self.assertIn('{data_prenotazione}', placeholders)

if __name__ == '__main__':
    unittest.main()
