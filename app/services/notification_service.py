from app import db, socketio
from app.models.notification import Notification, NotificationType
import json
from datetime import datetime

class NotificationService:
    @staticmethod
    def create_notification(type, title, message, booking_id=None, recipient_id=None, link=None, metadata=None):
        """
        Crea una notifica nel database ed emette un evento socket.
        """
        try:
            notif = Notification(
                type=type,
                title=title,
                message=message,
                booking_id=booking_id,
                recipient_id=recipient_id,
                link=link,
                metadata_json=json.dumps(metadata) if metadata else None,
                created_at=datetime.utcnow(),
                is_read=False,
                is_archived=False
            )
            db.session.add(notif)
            db.session.commit()

            # Prepare data for socket
            socket_data = notif.to_dict()
            
            # Emit to all connected clients (broadcast)
            # In a real multi-user app, we would emit to specific rooms based on recipient_id
            # For this admin panel, broadcasting to all admins is fine.
            socketio.emit('new_notification', socket_data)
            
            return notif
        except Exception as e:
            print(f"Error creating notification: {e}")
            db.session.rollback()
            return None

    @staticmethod
    def mark_as_read(notification_id):
        notif = Notification.query.get(notification_id)
        if notif:
            notif.is_read = True
            db.session.commit()
            return notif
        return None

    @staticmethod
    def mark_all_as_read(recipient_id=None):
        query = Notification.query.filter_by(is_read=False)
        if recipient_id:
            query = query.filter((Notification.recipient_id == recipient_id) | (Notification.recipient_id == None))
        
        updated_count = query.update({Notification.is_read: True}, synchronize_session=False)
        db.session.commit()
        return updated_count

    @staticmethod
    def archive_notification(notification_id):
        notif = Notification.query.get(notification_id)
        if notif:
            notif.is_archived = True
            db.session.commit()
            return notif
        return None

    @staticmethod
    def get_notifications(page=1, per_page=20, recipient_id=None, type=None, is_read=None, is_archived=False):
        query = Notification.query.filter_by(is_archived=is_archived)
        
        if recipient_id:
            query = query.filter((Notification.recipient_id == recipient_id) | (Notification.recipient_id == None))
            
        if type:
            query = query.filter_by(type=type)
            
        if is_read is not None:
            query = query.filter_by(is_read=is_read)
            
        # Order by newest first
        query = query.order_by(Notification.created_at.desc())
        
        return query.paginate(page=page, per_page=per_page, error_out=False)

    @staticmethod
    def get_unread_count(recipient_id=None):
        query = Notification.query.filter_by(is_read=False, is_archived=False)
        if recipient_id:
            query = query.filter((Notification.recipient_id == recipient_id) | (Notification.recipient_id == None))
        return query.count()
