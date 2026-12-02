from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.services.notification_service import NotificationService

bp = Blueprint('notifications', __name__)

@bp.route('/', methods=['GET'])
@jwt_required()
def get_notifications():
    try:
        current_user_id = get_jwt_identity()
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 20, type=int)
        type_filter = request.args.get('type')
        is_read = request.args.get('is_read')
        
        # Convert string 'true'/'false' to boolean if present
        if is_read is not None:
            if is_read.lower() == 'true':
                is_read = True
            elif is_read.lower() == 'false':
                is_read = False
            else:
                is_read = None
            
        pagination = NotificationService.get_notifications(
            page=page, 
            per_page=per_page, 
            recipient_id=current_user_id,
            type=type_filter,
            is_read=is_read
        )
        
        return jsonify({
            'notifications': [n.to_dict() for n in pagination.items],
            'total': pagination.total,
            'pages': pagination.pages,
            'current_page': page
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@bp.route('/unread-count', methods=['GET'])
@jwt_required()
def get_unread_count():
    try:
        current_user_id = get_jwt_identity()
        count = NotificationService.get_unread_count(recipient_id=current_user_id)
        return jsonify({'count': count})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@bp.route('/<int:id>/read', methods=['POST'])
@jwt_required()
def mark_read(id):
    try:
        notif = NotificationService.mark_as_read(id)
        if not notif:
            return jsonify({'error': 'Notification not found'}), 404
        return jsonify(notif.to_dict())
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@bp.route('/read-all', methods=['POST'])
@jwt_required()
def mark_all_read():
    try:
        current_user_id = get_jwt_identity()
        count = NotificationService.mark_all_as_read(recipient_id=current_user_id)
        return jsonify({'updated': count})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@bp.route('/<int:id>/archive', methods=['POST'])
@jwt_required()
def archive(id):
    try:
        notif = NotificationService.archive_notification(id)
        if not notif:
            return jsonify({'error': 'Notification not found'}), 404
        return jsonify(notif.to_dict())
    except Exception as e:
        return jsonify({'error': str(e)}), 500
