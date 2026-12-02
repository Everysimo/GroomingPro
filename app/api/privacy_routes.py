from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.services.privacy_service import PrivacyService
from app.models.deletion_request import DeletionRequest
import logging

bp = Blueprint('privacy', __name__)
logger = logging.getLogger(__name__)

@bp.route("/my-data", methods=["GET"])
@jwt_required()
def get_my_data():
    try:
        user_id = get_jwt_identity()
        data = PrivacyService.get_user_data(user_id)
        if not data:
            return jsonify({"msg": "User not found"}), 404
        return jsonify(data), 200
    except Exception as e:
        logger.error(f"Error fetching user data: {e}")
        return jsonify({"msg": "Internal Server Error"}), 500

@bp.route("/delete-request", methods=["POST"])
@jwt_required()
def request_deletion():
    try:
        user_id = get_jwt_identity()
        print(f"Requesting deletion for user_id: {user_id}")
        req = PrivacyService.initiate_deletion_request(user_id)
        return jsonify({
            "msg": "Deletion requested. Check your email for the confirmation code.",
            "request_id": req.id,
            "status": req.status
        }), 200
    except ValueError as e:
        print(f"ValueError in request_deletion: {e}")
        return jsonify({"msg": str(e)}), 400
    except Exception as e:
        logger.error(f"Error requesting deletion: {e}")
        print(f"Exception in request_deletion: {e}")
        return jsonify({"msg": "Internal Server Error"}), 500

@bp.route("/delete-confirm", methods=["POST"])
@jwt_required()
def confirm_deletion():
    try:
        data = request.get_json()
        request_id = data.get("request_id")
        code = data.get("code")
        
        if not request_id or not code:
            return jsonify({"msg": "Request ID and Code are required"}), 400
            
        # Verify ownership?
        # The service checks code. But we should check if request belongs to current user?
        # PrivacyService.confirm_deletion fetches by ID.
        # Ideally we should verify user_id matches get_jwt_identity().
        # But DeletionRequest has user_id.
        
        # Let's add verification in the service or here.
        # Fetch request first
        req = DeletionRequest.query.get(request_id)
        if not req:
            return jsonify({"msg": "Request not found"}), 404
            
        current_user_id = str(get_jwt_identity())
        if str(req.user_id) != current_user_id:
             return jsonify({"msg": "Unauthorized"}), 403
             
        success = PrivacyService.confirm_deletion(request_id, code)
        if success:
            return jsonify({"msg": "Account deletion completed successfully."}), 200
        else:
             return jsonify({"msg": "Deletion processing failed or pending."}), 202
             
    except ValueError as e:
        return jsonify({"msg": str(e)}), 400
    except Exception as e:
        logger.error(f"Error confirming deletion: {e}")
        return jsonify({"msg": "Internal Server Error"}), 500

@bp.route("/status/<ticket_id>", methods=["GET"])
def check_status(ticket_id):
    """
    Public or Protected endpoint to check status.
    Facebook might use this as 'Data Deletion Callback' if we return specific JSON.
    For now, simple status check.
    """
    req = DeletionRequest.query.get(ticket_id)
    if not req:
        return jsonify({"msg": "Ticket not found"}), 404
        
    return jsonify({
        "url": request.url,
        "confirmation_code": req.id, # Using ID as confirmation code for external callback
        "status": req.status,
        "request_date": req.request_date.isoformat(),
        "completed_at": req.completed_at.isoformat() if req.completed_at else None
    }), 200
