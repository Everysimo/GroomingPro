from app import db
from app.models.animal import AnimalType, Size, CoatType
from app.models.service import Service
from app.models.schedule import WorkingDay, TimeSlot
from app.models.auto_messages import AutomationRule
from datetime import time
import json
import logging

logger = logging.getLogger(__name__)

def initialize_new_admin_data(admin_id):
    """
    Inizializza il database per un nuovo admin con un set completo di dati di default.
    Questo include:
    - Tipi di animali (5-10)
    - Servizi standard (8-12)
    - Taglie (4-6)
    - Tipi di pelo (3-5)
    - Orari di lavoro (Lun-Sab 09-18)
    - Regole di automazione di base
    """
    try:
        logger.info(f"Starting initialization for admin_id: {admin_id}")

        # 1. Animal Types (9 types)
        animal_types_data = [
            {"name": "Cane", "icon": "dog", "description": "Amico fedele"},
            {"name": "Gatto", "icon": "cat", "description": "Indipendente e agile"},
            {"name": "Coniglio", "icon": "rabbit", "description": "Piccolo e veloce"},
            {"name": "Criceto", "icon": "hamster", "description": "Piccolo roditore"},
            {"name": "Uccello", "icon": "bird", "description": "Volatile"},
            {"name": "Pesce", "icon": "fish", "description": "Acquatico"},
            {"name": "Tartaruga", "icon": "turtle", "description": "Lento e saggio"},
            {"name": "Furetto", "icon": "paw", "description": "Giocherellone"},
            {"name": "Porcellino d'India", "icon": "paw", "description": "Roditore affettuoso"}
        ]
        
        for item in animal_types_data:
            if not AnimalType.query.filter_by(admin_id=admin_id, name=item['name']).first():
                db.session.add(AnimalType(
                    admin_id=admin_id, 
                    name=item['name'], 
                    icon=item['icon'],
                    description=item['description']
                ))

        # 2. Sizes (4 sizes)
        sizes_data = [
            {"name": "Piccola", "modifier": 1.0, "min": 0, "max": 10},
            {"name": "Media", "modifier": 1.2, "min": 10, "max": 25},
            {"name": "Grande", "modifier": 1.5, "min": 25, "max": 45},
            {"name": "Extra Large", "modifier": 2.0, "min": 45, "max": 100}
        ]
        
        for item in sizes_data:
            if not Size.query.filter_by(admin_id=admin_id, name=item['name']).first():
                db.session.add(Size(
                    admin_id=admin_id,
                    name=item['name'], 
                    price_multiplier=item['modifier'],
                    min_weight_kg=item['min'],
                    max_weight_kg=item['max']
                ))

        # 3. Coat Types (5 types)
        coat_data = [
            {"name": "Corto", "modifier": 1.0, "description": "Pelo corto e facile da gestire"},
            {"name": "Medio", "modifier": 1.2, "description": "Lunghezza media"},
            {"name": "Lungo", "modifier": 1.5, "description": "Richiede cura costante"},
            {"name": "Riccio", "modifier": 1.4, "description": "Pelo riccio o ondulato"},
            {"name": "Liscio", "modifier": 1.0, "description": "Pelo liscio e setoso"}
        ]
        
        for item in coat_data:
            if not CoatType.query.filter_by(admin_id=admin_id, name=item['name']).first():
                db.session.add(CoatType(
                    admin_id=admin_id, 
                    name=item['name'], 
                    time_multiplier=item['modifier'],
                    description=item['description']
                ))

        # 4. Services (10 services)
        services_data = [
            {"name": "Toelettatura Completa", "duration": 60, "price": 40.0, "desc": "Servizio completo di pulizia e taglio"},
            {"name": "Bagno", "duration": 30, "price": 20.0, "desc": "Lavaggio e asciugatura"},
            {"name": "Taglio Unghie", "duration": 10, "price": 5.0, "desc": "Cura delle unghie"},
            {"name": "Pulizia Orecchie", "duration": 15, "price": 10.0, "desc": "Igiene auricolare"},
            {"name": "Stripping", "duration": 90, "price": 60.0, "desc": "Tecnica per peli duri"},
            {"name": "Tosatura", "duration": 45, "price": 30.0, "desc": "Taglio a macchinetta"},
            {"name": "Bagno Antiparassitario", "duration": 45, "price": 35.0, "desc": "Trattamento contro parassiti"},
            {"name": "Spazzolatura", "duration": 20, "price": 15.0, "desc": "Rimozione pelo morto"},
            {"name": "Igiene Orale", "duration": 15, "price": 10.0, "desc": "Pulizia denti base"},
            {"name": "Trattamento Idratante", "duration": 15, "price": 12.0, "desc": "Per peli secchi o rovinati"}
        ]
        
        for item in services_data:
            if not Service.query.filter_by(admin_id=admin_id, name=item['name']).first():
                db.session.add(Service(
                    admin_id=admin_id,
                    name=item['name'], 
                    base_duration_minutes=item['duration'],
                    base_price=item['price'],
                    description=item['desc']
                ))

        # 5. Working Hours (Mon-Sat 09:00-18:00)
        # Check if working days exist, if not create them
        existing_days = WorkingDay.query.filter_by(admin_id=admin_id).count()
        if existing_days == 0:
            for day in range(7):
                is_open = (day != 6) # Sunday (6) closed
                new_wd = WorkingDay(
                    admin_id=admin_id,
                    day_of_week=day, 
                    is_working=is_open
                )
                db.session.add(new_wd)
                db.session.flush() # Need ID for slots
                
                if is_open:
                    slot = TimeSlot(
                        working_day_id=new_wd.id,
                        start_time=time(9, 0),
                        end_time=time(18, 0)
                    )
                    db.session.add(slot)

        # 6. Automation Rules
        default_rules = [
            {"trigger": "booking_created", "template": "booking_created_flow", "config": None},
            {"trigger": "booking_updated", "template": "booking_updated_flow", "config": None},
            {"trigger": "booking_cancelled", "template": "booking_cancelled", "config": None},
            {"trigger": "booking_reminder", "template": "booking_reminder_flow", "config": json.dumps({"offset_minutes": 1440})}
        ]

        for rule_data in default_rules:
            if not AutomationRule.query.filter_by(admin_id=admin_id, trigger_type=rule_data["trigger"]).first():
                rule = AutomationRule(
                    admin_id=admin_id,
                    trigger_type=rule_data["trigger"],
                    template_name=rule_data["template"],
                    trigger_config=rule_data["config"],
                    is_active=True
                )
                db.session.add(rule)

        db.session.commit()
        logger.info(f"Initialization completed for admin_id: {admin_id}")
        return True

    except Exception as e:
        db.session.rollback()
        logger.error(f"Error initializing data for admin_id {admin_id}: {str(e)}", exc_info=True)
        raise e
