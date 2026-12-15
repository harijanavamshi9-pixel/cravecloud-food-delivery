from flask import Blueprint, jsonify
from flask_jwt_extended import get_jwt_identity, jwt_required

from services.dynamodb_service import db

notification_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@notification_bp.route("", methods=["GET"])
@jwt_required()
def list_notifications():
    user_id = get_jwt_identity()
    items = db.query_index("notifications", "user_id-index", "user_id", user_id)
    items.sort(key=lambda n: n.get("created_at", ""), reverse=True)
    unread_count = sum(1 for n in items if not n.get("is_read"))
    return jsonify({"notifications": items[:30], "unread_count": unread_count}), 200


@notification_bp.route("/<notification_id>/read", methods=["PUT"])
@jwt_required()
def mark_read(notification_id: str):
    user_id = get_jwt_identity()
    notif = db.get("notifications", "notification_id", notification_id)
    if not notif or notif.get("user_id") != user_id:
        return jsonify({"error": "Notification not found"}), 404
    updated = db.update("notifications", "notification_id", notification_id, {"is_read": True})
    return jsonify({"notification": updated}), 200


@notification_bp.route("/read-all", methods=["PUT"])
@jwt_required()
def mark_all_read():
    user_id = get_jwt_identity()
    items = db.query_index("notifications", "user_id-index", "user_id", user_id)
    for item in items:
        if not item.get("is_read"):
            db.update("notifications", "notification_id", item["notification_id"], {"is_read": True})
    return jsonify({"message": "All notifications marked as read"}), 200
