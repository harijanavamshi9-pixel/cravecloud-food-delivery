from datetime import datetime, timezone
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity

from models.schemas import generate_id, utc_now_iso
from services.auth_service import role_required
from services.dynamodb_service import db
from services.sns_service import sns_service

delivery_bp = Blueprint("delivery", __name__, url_prefix="/api/delivery")


def _get_or_create_partner(user_id: str) -> dict:
    matches = db.query_index("delivery_partners", "user_id-index", "user_id", user_id)
    if matches:
        return matches[0]
    user = db.get("users", "user_id", user_id) or {}
    partner = {
        "partner_id": generate_id("partner"),
        "user_id": user_id,
        "name": user.get("name", "Delivery Partner"),
        "phone": user.get("phone", ""),
        "vehicle_type": "Two-Wheeler",
        "vehicle_number": "KA-01-CC-1024",
        "current_zone": user.get("selected_location", "Bengaluru"),
        "is_available": True,
        "active_order_id": None,
        "total_deliveries": 0,
        "total_earnings": 0.0,
        "rating": 5.0,
        "created_at": utc_now_iso(),
    }
    db.put("delivery_partners", "partner_id", partner)
    return partner


@delivery_bp.route("/profile", methods=["GET"])
@role_required("delivery_partner")
def get_partner_profile():
    user_id = get_jwt_identity()
    partner = _get_or_create_partner(user_id)
    return jsonify({"partner": partner}), 200


@delivery_bp.route("/availability", methods=["PUT"])
@role_required("delivery_partner")
def update_availability():
    user_id = get_jwt_identity()
    partner = _get_or_create_partner(user_id)
    data = request.get_json(silent=True) or {}
    updates = {}
    if "is_available" in data:
        updates["is_available"] = bool(data["is_available"])
    if "current_zone" in data and str(data["current_zone"]).strip():
        updates["current_zone"] = str(data["current_zone"]).strip()
    if "vehicle_type" in data:
        updates["vehicle_type"] = str(data["vehicle_type"]).strip()
    if "vehicle_number" in data:
        updates["vehicle_number"] = str(data["vehicle_number"]).strip()

    updated = db.update("delivery_partners", "partner_id", partner["partner_id"], updates)
    return jsonify({"partner": updated}), 200


@delivery_bp.route("/available", methods=["GET"])
@role_required("delivery_partner")
def available_deliveries():
    all_orders = db.scan("orders")
    available = [
        o
        for o in all_orders
        if not o.get("delivery_partner_id")
        and o.get("order_status") in ("ready_for_pickup", "preparing", "accepted")
    ]
    available.sort(
        key=lambda o: (0 if o.get("order_status") == "ready_for_pickup" else 1, o.get("created_at", "")),
    )
    return jsonify({"orders": available, "count": len(available)}), 200


@delivery_bp.route("/active", methods=["GET"])
@role_required("delivery_partner")
def active_deliveries():
    user_id = get_jwt_identity()
    partner = _get_or_create_partner(user_id)
    all_orders = db.scan("orders")
    active = [
        o
        for o in all_orders
        if o.get("delivery_partner_id") == partner["partner_id"]
        and o.get("order_status") not in ("delivered", "cancelled", "rejected")
    ]
    active.sort(key=lambda o: o.get("updated_at", ""), reverse=True)
    return jsonify({"orders": active, "count": len(active)}), 200


@delivery_bp.route("/history", methods=["GET"])
@role_required("delivery_partner")
def delivery_history():
    user_id = get_jwt_identity()
    partner = _get_or_create_partner(user_id)
    all_orders = db.scan("orders")
    completed = [
        o
        for o in all_orders
        if o.get("delivery_partner_id") == partner["partner_id"]
        and o.get("order_status") == "delivered"
    ]
    completed.sort(key=lambda o: o.get("updated_at", ""), reverse=True)
    return jsonify({"orders": completed, "count": len(completed)}), 200


@delivery_bp.route("/earnings", methods=["GET"])
@role_required("delivery_partner")
def delivery_earnings():
    user_id = get_jwt_identity()
    partner = _get_or_create_partner(user_id)
    all_orders = db.scan("orders")
    delivered = [
        o
        for o in all_orders
        if o.get("delivery_partner_id") == partner["partner_id"]
        and o.get("order_status") == "delivered"
    ]

    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    today_earnings = 0.0
    recent_payouts = []
    for order in delivered:
        payout = float(order.get("delivery_payout", 45.0))
        if str(order.get("updated_at", "")).startswith(today_str):
            today_earnings += payout
        recent_payouts.append(
            {
                "order_id": order["order_id"],
                "restaurant_name": order.get("restaurant_name"),
                "area": (order.get("delivery_address") or {}).get("city", "Bengaluru"),
                "payout": payout,
                "delivered_at": order.get("updated_at"),
            }
        )

    recent_payouts.sort(key=lambda x: x.get("delivered_at", ""), reverse=True)
    return jsonify(
        {
            "partner": partner,
            "summary": {
                "total_earnings": round(float(partner.get("total_earnings", 0.0)), 2),
                "today_earnings": round(today_earnings, 2),
                "total_deliveries": int(partner.get("total_deliveries", 0)),
                "rating": float(partner.get("rating", 5.0)),
                "avg_payout_per_order": round(
                    sum(p["payout"] for p in recent_payouts) / len(recent_payouts), 2
                )
                if recent_payouts
                else 45.0,
            },
            "payouts": recent_payouts[:15],
        }
    ), 200


@delivery_bp.route("/orders/<order_id>/accept", methods=["POST"])
@role_required("delivery_partner")
def accept_delivery_request(order_id: str):
    user_id = get_jwt_identity()
    partner = _get_or_create_partner(user_id)
    order = db.get("orders", "order_id", order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404
    if order.get("delivery_partner_id"):
        return jsonify({"error": "This order has already been accepted by another partner"}), 409
    if order.get("order_status") not in ("accepted", "preparing", "ready_for_pickup"):
        return jsonify({"error": "Order is not available for delivery assignment"}), 400

    now = utc_now_iso()
    history = list(order.get("status_history") or [])
    history.append(
        {
            "status": order["order_status"],
            "timestamp": now,
            "note": f"Delivery partner {partner['name']} assigned",
            "updated_by": "delivery_partner",
        }
    )

    updated_order = db.update(
        "orders",
        "order_id",
        order_id,
        {
            "delivery_partner_id": partner["partner_id"],
            "delivery_partner_name": partner["name"],
            "delivery_partner_phone": partner["phone"],
            "status_history": history,
            "updated_at": now,
        },
    )
    db.update(
        "delivery_partners",
        "partner_id",
        partner["partner_id"],
        {"active_order_id": order_id},
    )
    return jsonify({"order": updated_order}), 200


@delivery_bp.route("/orders/<order_id>/status", methods=["PUT"])
@role_required("delivery_partner")
def update_delivery_status(order_id: str):
    user_id = get_jwt_identity()
    partner = _get_or_create_partner(user_id)
    order = db.get("orders", "order_id", order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404
    if order.get("delivery_partner_id") != partner["partner_id"]:
        return jsonify({"error": "You are not assigned to this order"}), 403

    data = request.get_json(silent=True) or {}
    action = (data.get("status") or "").strip()
    now = utc_now_iso()
    history = list(order.get("status_history") or [])

    if action in ("picked_up", "out_for_delivery"):
        if order.get("order_status") not in ("ready_for_pickup", "preparing", "accepted"):
            return jsonify({"error": f"Cannot mark out for delivery from '{order.get('order_status')}'"}), 400
        history.append(
            {
                "status": "out_for_delivery",
                "timestamp": now,
                "note": f"Order picked up by {partner['name']} and out for delivery",
                "updated_by": "delivery_partner",
            }
        )
        updated_order = db.update(
            "orders",
            "order_id",
            order_id,
            {
                "order_status": "out_for_delivery",
                "picked_up_at": now,
                "status_history": history,
                "updated_at": now,
            },
        )
        sns_result = sns_service.publish_order_event(
            "OUT_FOR_DELIVERY", updated_order, target_user_ids=[order.get("customer_id")]
        )
        return jsonify({"order": updated_order, "notification": sns_result}), 200

    if action == "delivered":
        if order.get("order_status") != "out_for_delivery":
            return jsonify({"error": "Order must be out for delivery before marking delivered"}), 400
        history.append(
            {
                "status": "delivered",
                "timestamp": now,
                "note": f"Order delivered successfully by {partner['name']}",
                "updated_by": "delivery_partner",
            }
        )
        order_updates = {
            "order_status": "delivered",
            "delivered_at": now,
            "status_history": history,
            "updated_at": now,
        }
        if order.get("payment_status") == "pending":
            order_updates["payment_status"] = "paid"

        updated_order = db.update("orders", "order_id", order_id, order_updates)
        payout = float(order.get("delivery_payout", 45.0))
        db.update(
            "delivery_partners",
            "partner_id",
            partner["partner_id"],
            {
                "active_order_id": None,
                "total_deliveries": int(partner.get("total_deliveries", 0)) + 1,
                "total_earnings": round(float(partner.get("total_earnings", 0.0)) + payout, 2),
            },
        )
        rest = db.get("restaurants", "restaurant_id", order["restaurant_id"])
        targets = [order.get("customer_id")]
        if rest and rest.get("owner_id"):
            targets.append(rest["owner_id"])
        sns_result = sns_service.publish_order_event(
            "ORDER_DELIVERED", updated_order, target_user_ids=targets
        )
        return jsonify({"order": updated_order, "notification": sns_result}), 200

    return jsonify({"error": "Invalid status. Use 'picked_up', 'out_for_delivery', or 'delivered'"}), 400
