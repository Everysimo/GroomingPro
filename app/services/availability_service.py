from app import db
from app.models.booking import Booking
from app.models.schedule import WorkingDay, Availability
from app.models.service import Service
from app.models.time_matrix import TimeMatrix
from app.models.animal import AnimalType, Size, CoatType
from datetime import datetime, timedelta, time

class AvailabilityService:
    @staticmethod
    def get_available_slots(admin_id, date_str, duration_minutes):
        """
        Trova gli slot disponibili per una data specifica che possano contenere 'duration_minutes'.
        Restituisce una lista di orari (HH:MM).
        """
        try:
            target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            day_of_week = target_date.weekday() # 0=Lun, 6=Dom
        except ValueError:
            return []

        # 1. Recupera SLOT di apertura
        working_slots = []

        # Prima controlla Availability specifica (es. ferie o aperture straordinarie)
        specific_avail = Availability.query.filter_by(admin_id=admin_id, specific_date=target_date).first()
        
        if specific_avail:
            if not specific_avail.is_available:
                return [] # Chiuso specificamente
            
            # Se ha slot specifici, usali
            if specific_avail.time_slots:
                for slot in specific_avail.time_slots:
                    working_slots.append((slot.start_time, slot.end_time))
        
        # Se non abbiamo ancora slot (perché non c'è specific_avail o non ha slot custom), usa WorkingDay
        if not working_slots:
            working_day = WorkingDay.query.filter_by(admin_id=admin_id, day_of_week=day_of_week).first()
            if not working_day or not working_day.is_working:
                return [] # Giorno di chiusura standard o non trovato
            
            if working_day.time_slots:
                for slot in working_day.time_slots:
                    working_slots.append((slot.start_time, slot.end_time))

        if not working_slots:
             return [] # Nessun orario definito

        # 2. Recupera prenotazioni esistenti
        next_day = target_date + timedelta(days=1)
        bookings = Booking.query.filter(
            Booking.admin_id == admin_id,
            Booking.datetime >= datetime.combine(target_date, time.min),
            Booking.datetime < datetime.combine(next_day, time.min),
            Booking.status != 'cancelled'
        ).all()
        
        # Costruiamo lista di intervalli occupati [(start, end), ...]
        busy_intervals = []
        for b in bookings:
            start = b.datetime
            end = start + timedelta(minutes=b.duration_minutes)
            busy_intervals.append((start, end))
        
        busy_intervals.sort(key=lambda x: x[0])

        # 3. Algoritmo ricerca slot (Gap Analysis) per OGNI slot lavorativo
        available_slots = []
        step_minutes = 30 
        
        for start_time, end_time in working_slots:
            # Converti in datetime
            open_dt = datetime.combine(target_date, start_time)
            close_dt = datetime.combine(target_date, end_time)
            
            current_time = open_dt

            while current_time + timedelta(minutes=duration_minutes) <= close_dt:
                potential_end = current_time + timedelta(minutes=duration_minutes)
                
                # Verifica collisioni
                is_conflict = False
                for busy_start, busy_end in busy_intervals:
                    # Overlap logic: start1 < end2 AND end1 > start2
                    if current_time < busy_end and potential_end > busy_start:
                        is_conflict = True
                        break
                
                if not is_conflict:
                    available_slots.append({
                        "id": current_time.strftime("%H:%M"),
                        "title": current_time.strftime("%H:%M"),
                        "enabled": True
                    })

                current_time += timedelta(minutes=step_minutes)
        
        # Sort final list just in case slots were not ordered
        available_slots.sort(key=lambda x: x['id'])

        return available_slots

    @staticmethod
    def calculate_total_duration(admin_id, animal_type_id, size_id, coat_type_id, service_id=None):
        """
        Calcola la durata basata su TimeMatrix o fallback.
        Se service_id non è fornito, cerca un servizio di default o usa logica base.
        """
        # Default service se non specificato (es. Lavaggio Base)
        if not service_id:
            default_service = Service.query.filter_by(admin_id=admin_id, name="Lavaggio Base").first()
            service_id = default_service.id if default_service else None

        if not service_id or not animal_type_id or not size_id or not coat_type_id:
            return 30 # Fallback generico

        # 1. Cerca in TimeMatrix
        matrix_entry = TimeMatrix.query.filter_by(
            admin_id=admin_id,
            animal_type_id=animal_type_id,
            size_id=size_id,
            coat_type_id=coat_type_id,
            service_id=service_id
        ).first()

        if matrix_entry:
            return matrix_entry.duration_minutes

        # 2. Fallback Calculation
        service = Service.query.get(service_id)
        coat = CoatType.query.get(coat_type_id)
        
        base = service.base_duration_minutes if service else 30
        multiplier = float(coat.time_multiplier) if coat else 1.0
        
        return int(base * multiplier)
