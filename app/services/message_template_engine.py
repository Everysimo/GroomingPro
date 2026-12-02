import locale
from datetime import datetime
from decimal import Decimal

class SafeDict(dict):
    """
    A dictionary that returns a placeholder string for missing keys
    instead of raising a KeyError.
    """
    def __missing__(self, key):
        return f"[{key}]"

class MessageTemplateEngine:
    """
    Engine for rendering dynamic messages using booking data.
    """
    
    REQUIRED_CONTEXT_KEYS = [
        'nome_cliente', 'data_prenotazione', 'ora_prenotazione'
    ]

    def __init__(self):
        # Attempt to set Italian locale for dates, fallback to default if not available
        try:
            locale.setlocale(locale.LC_TIME, 'it_IT.utf8')
        except Exception:
            try:
                locale.setlocale(locale.LC_TIME, 'it_IT')
            except Exception:
                pass

    def validate_booking(self, booking):
        """
        Validates that the booking has the minimum required information.
        """
        if not booking:
            raise ValueError("Booking object is required")
        if not booking.customer:
            raise ValueError("Booking has no associated customer")
        if not booking.datetime:
            raise ValueError("Booking has no date/time")

    def _format_currency(self, amount):
        if amount is None:
            return "0.00€"
        return f"{amount:.2f}€"

    def _build_context(self, booking):
        """
        Extracts and formats data from the booking object into a dictionary.
        """
        customer = booking.customer
        
        # Format Date and Time
        # Try to use locale-aware format if possible, otherwise standard
        try:
            day_name = booking.datetime.strftime("%A")
            month_name = booking.datetime.strftime("%B")
        except:
            day_name = booking.datetime.strftime("%A")
            month_name = booking.datetime.strftime("%B")

        date_str = booking.datetime.strftime("%d/%m/%Y")
        time_str = booking.datetime.strftime("%H:%M")

        # Services
        services_list = []
        if booking.booking_services:
            services_list = [bs.service.name for bs in booking.booking_services if bs.service]
        
        services_str = ", ".join(services_list) if services_list else "Servizio Generico"

        # Animals
        animals_list = []
        if booking.booking_animals:
            animals_list = [ba.animal.name for ba in booking.booking_animals if ba.animal]
        animals_str = ", ".join(animals_list) if animals_list else ""

        # Store Settings
        store_address = ""
        store_phone = ""
        store_name = ""
        if booking.admin and booking.admin.store_settings:
            store_address = booking.admin.store_settings.store_address or ""
            store_phone = booking.admin.store_settings.store_phone or ""
            store_name = booking.admin.store_settings.store_name or ""
        
        # Professional (Admin)
        professional_name = booking.admin.username if booking.admin else "Staff"

        # Duration
        duration_min = booking.duration_minutes
        
        # Cancellation Policy (Static for now, could be dynamic)
        policy = "Puoi cancellare o modificare la prenotazione fino a 24 ore prima dell'appuntamento."

        # Confirmation Link (Mock)
        # In prod: f"https://myapp.com/booking/{booking.id}/confirm"
        link_conferma = f"https://example.com/booking/{booking.id}"

        return {
            'nome_cliente': customer.name if customer and customer.name else "Cliente",
            'telefono_cliente': customer.phone if customer and customer.phone else "",
            'email_cliente': customer.email if customer and customer.email else "",
            
            'data_prenotazione': date_str,
            'ora_prenotazione': time_str,
            'giorno_settimana': day_name.capitalize(),
            'mese': month_name.capitalize(),
            
            'servizi': services_str,
            'animali': animals_str,
            
            'totale': self._format_currency(booking.total_price),
            'note': booking.notes if booking.notes else "",
            'id_prenotazione': str(booking.id),
            
            'durata': f"{duration_min} min",
            'professionista': professional_name,
            'indirizzo_sede': store_address,
            'telefono_sede': store_phone,
            'nome_sede': store_name,
            'politiche_cancellazione': policy,
            'link_conferma': link_conferma
        }

    def render(self, template_str, booking):
        """
        Replaces placeholders in template_str with data from booking.
        """
        if not template_str:
            return ""
        
        self.validate_booking(booking)
        
        context = self._build_context(booking)
        
        # Use format_map with SafeDict to handle missing keys or typos in template
        return template_str.format_map(SafeDict(context))

    def get_available_placeholders(self):
        """
        Returns a list of available placeholders for UI/Documentation.
        """
        return [
            '{nome_cliente}', '{telefono_cliente}', '{email_cliente}',
            '{data_prenotazione}', '{ora_prenotazione}', 
            '{giorno_settimana}', '{mese}',
            '{servizi}', '{animali}', '{totale}', 
            '{note}', '{id_prenotazione}',
            '{durata}', '{professionista}',
            '{indirizzo_sede}', '{telefono_sede}', '{nome_sede}',
            '{politiche_cancellazione}', '{link_conferma}'
        ]
