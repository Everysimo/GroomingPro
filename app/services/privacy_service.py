from app import db
from app.models.admin import Admin
from app.models.deletion_request import DeletionRequest
from app.models.booking import Booking
from app.services.email_service import EmailService
import random
import string
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

class PrivacyService:
    @staticmethod
    def get_user_data(user_id):
        admin = Admin.query.get(user_id)
        if not admin:
            return None
        return admin.to_dict()

    @staticmethod
    def initiate_deletion_request(user_id):
        admin = Admin.query.get(user_id)
        if not admin:
            raise ValueError("User not found")
            
        # Check if pending request exists
        existing = DeletionRequest.query.filter_by(user_id=user_id, status='pending').first()
        if existing:
            # Resend code
            code = existing.confirmation_code
            logger.info(f"Resending deletion code {code} to {admin.email}")
            try:
                EmailService.send_deletion_code(admin.email, code)
            except Exception as e:
                logger.error(f"Failed to resend deletion email: {e}", exc_info=True)
            return existing
            
        code = ''.join(random.choices(string.digits, k=6))
        req = DeletionRequest(
            user_id=user_id,
            user_identifier=admin.email,
            confirmation_code=code,
            status='pending'
        )
        db.session.add(req)
        db.session.commit()
        
        logger.info(f"Sending new deletion code {code} to {admin.email}")
        try:
            EmailService.send_deletion_code(admin.email, code)
        except Exception as e:
            logger.error(f"Failed to send deletion email: {e}", exc_info=True)
        return req

    @staticmethod
    def confirm_deletion(request_id, code):
        req = DeletionRequest.query.get(request_id)
        if not req:
            raise ValueError("Request not found")
            
        if req.confirmation_code != code:
            raise ValueError("Invalid code")
            
        req.status = 'confirmed'
        db.session.commit()
        
        # Trigger processing (sync for now)
        return PrivacyService.process_deletion(req.id)

    @staticmethod
    def process_deletion(request_id):
        req = DeletionRequest.query.get(request_id)
        if not req or req.status != 'confirmed':
            return False
            
        try:
            req.status = 'processing'
            db.session.commit()
            
            user_identifier = req.user_identifier
            user_id_to_delete = req.user_id
            
            # 1. Unlink request to avoid FK constraints issues during deletion
            req.user_id = None
            db.session.add(req)
            
            # 2. Find Admin
            admin = Admin.query.get(user_id_to_delete)
            if admin:
                # 3. Delete Bookings explicitly (if not cascaded from Admin, which they aren't fully)
                # Booking has admin_id, but check if cascading is set on DB level.
                # Safest is to delete them.
                bookings = Booking.query.filter_by(admin_id=admin.id).all()
                for b in bookings:
                    db.session.delete(b)
                
                # 4. Delete Admin (Cascades to StoreSettings)
                db.session.delete(admin)
                
            req.status = 'completed'
            req.completed_at = datetime.utcnow()
            
            db.session.commit()
            
            EmailService.send_deletion_completed(user_identifier)
            return True
            
        except Exception as e:
            db.session.rollback()
            req.status = 'failed'
            req.notes = str(e)
            db.session.commit()
            logger.error(f"Deletion failed for request {request_id}: {e}")
            raise e
