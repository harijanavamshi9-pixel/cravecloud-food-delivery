from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required

from models.schemas import calculate_bill, generate_id, utc_now_iso
from services.auth_service import role_required
from services.dynamodb_service import db
from services.sns_service import sns_service

order_bp = Blueprint("orders", __name__, url_prefix="/api/orders")

OWNER_TRANSITIONS = {
    "placed": ("accepted", "rejected"),
    "accepted": ("preparing",),
    "preparing": ("ready_for_pickup",),
}

EVENT_BY_STATUS = {
    "accepted": "ORDER_ACCEPTED",
    "preparing": "ORDER_PREPARING",
    "ready_for_pickup": "ORDER_READY",
    "rejected": "ORDER_REJECTED",
}


@order_bp.route("", methods=["POST"])
@role_required("customer")
def place_order():
    user_id = get_jwt_identity()
    user = db.get("users", "user_id", user_id)
    if not user:
        return jsonify({"error": "Customer account not found"}), 404

    data = request.get_json(silent=True) or {}
    delivery_address = data.get("delivery_address")
    if not delivery_address or not delivery_address.get("street"):
        return jsonify({"error": "Please select or provide a delivery address"}), 400

    cart = db.get("carts", "user_id", user_id)
    items = data.get("items") or (cart.get("items") if cart else [])
    restaurant_id = data.get("restaurant_id") or (cart.get("restaurant_id") if cart else None)
    coupon_code = data.get("coupon_code") if "coupon_code" in data else (cart.get("coupon_code") if cart else None)

    if not items or not restaurant_id:
        return jsonify({"error": "Cart is empty"}), 400

    rest = db.get("restaurants", "restaurant_id", restaurant_id)
    if not rest:
        return jsonify({"error": "Restaurant not found"}), 404
    if not rest.get("is_open", True):
        return jsonify({"error": f"{rest.get('name')} is currently closed"}), 400

    validated_items = []
    for entry in items:
        food = db.get("food_items", "food_id", entry.get("food_id", ""))
        if not food or food.get("restaurant_id") != restaurant_id:
            return jsonify({"error": "One or more food items are invalid"}), 400
        if not food.get("is_available", True):
            return jsonify({"error": f"{food['name']} is currently unavailable"}), 400
        qty = int(entry.get("quantity", 0))
        if qty < 1:
            return jsonify({"error": "Item quantity must be at least 1"}), 400
        validated_items.append(
            {
                "food_id": food["food_id"],
                "name": food["name"],
                "price": float(food["price"]),
                "quantity": qty,
                "image_url": food.get("image_url"),
                "is_veg": bool(food.get("is_veg", True)),
            }
        )

    bill = calculate_bill(
        validated_items,
        delivery_fee=float(rest.get("delivery_fee", 35.0)),
        coupon_code=coupon_code,
    )

    payment_method = (data.get("payment_method") or "UPI").strip()
    payment_details = data.get("payment_details") or {}
    if payment_method == "UPI" and payment_details.get("upi_id"):
        upi_id = str(payment_details["upi_id"]).strip()
        if "@" not in upi_id or len(upi_id) < 4:
            return jsonify({"error": "Please enter a valid UPI ID (e.g. name@okaxis)"}), 400
        payment_details = {**payment_details, "upi_id": upi_id}

    pay_now = bool(data.get("pay_now", payment_method != "Cash on Delivery"))
    payment_status = "paid" if pay_now else "pending"

    now = utc_now_iso()
    order_id = generate_id("ord")
    order = {
        "order_id": order_id,
        "customer_id": user_id,
        "customer_name": user.get("name"),
        "customer_phone": user.get("phone") or data.get("customer_phone") or "",
        "restaurant_id": restaurant_id,
        "restaurant_name": rest.get("name"),
        "restaurant_address": f"{rest.get('address', '')}, {rest.get('city', '')}".strip(", "),
        "delivery_partner_id": None,
        "delivery_partner_name": None,
        "delivery_partner_phone": None,
        "items": validated_items,
        "delivery_address": delivery_address,
        "coupon_code": bill["coupon_code"],
        "subtotal": bill["subtotal"],
        "discount_amount": bill["discount_amount"],
        "delivery_fee": bill["delivery_fee"],
        "tax_amount": bill["tax_amount"],
        "total_amount": bill["total_amount"],
        "payment_method": payment_method,
        "payment_details": payment_details,
        "payment_status": payment_status,
        "transaction_id": generate_id("txn") if payment_status == "paid" else None,
        "order_status": "placed",
        "delivery_payout": round(max(40.0, bill["subtotal"] * 0.08), 2),
        "is_reviewed": False,
        "status_history": [
            {
                "status": "placed",
                "timestamp": now,
                "note": "Order placed by customer",
                "updated_by": "customer",
            }
        ],
        "created_at": now,
        "updated_at": now,
    }
    db.put("orders", "order_id", order)
    db.delete("carts", "user_id", user_id)

    sns_result = sns_service.publish_order_event(
        "ORDER_CONFIRMED",
        order,
        target_user_ids=[user_id, rest.get("owner_id")],
    )
    return jsonify({"order": order, "notification": sns_result}), 201


@order_bp.route("/<order_id>/pay", methods=["POST"])
@role_required("customer")
def pay_order(order_id: str):
    user_id = get_jwt_identity()
    order = db.get("orders", "order_id", order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404
    if order.get("customer_id") != user_id:
        return jsonify({"error": "Unauthorized"}), 403
    if order.get("payment_status") == "paid":
        return jsonify({"order": order, "message": "Order already paid"}), 200

    data = request.get_json(silent=True) or {}
    payment_method = (data.get("payment_method") or order.get("payment_method") or "UPI").strip()
    payment_details = data.get("payment_details") or order.get("payment_details") or {}
    if payment_method == "UPI" and payment_details.get("upi_id"):
        upi_id = str(payment_details["upi_id"]).strip()
        if "@" not in upi_id or len(upi_id) < 4:
            return jsonify({"error": "Please enter a valid UPI ID (e.g. name@okaxis)"}), 400
        payment_details = {**payment_details, "upi_id": upi_id}

    updates = {
        "payment_status": "paid",
        "payment_method": payment_method,
        "payment_details": payment_details,
        "transaction_id": generate_id("txn"),
        "updated_at": utc_now_iso(),
    }
    updated = db.update("orders", "order_id", order_id, updates)
    return jsonify({"order": updated}), 200


@order_bp.route("", methods=["GET"])
@jwt_required()
def list_orders():
    user_id = get_jwt_identity()
    role = get_jwt().get("role")
    status_filter = (request.args.get("status") or "").strip()

    if role == "customer":
        orders = db.query_index("orders", "customer_id-index", "customer_id", user_id)
    elif role == "restaurant_owner":
        my_rests = db.query_index("restaurants", "owner_id-index", "owner_id", user_id)
        orders = []
        for rest in my_rests:
            orders.extend(db.query_index("orders", "restaurant_id-index", "restaurant_id", rest["restaurant_id"]))
    elif role == "delivery_partner":
        partners = db.query_index("delivery_partners", "user_id-index", "user_id", user_id)
        partner_id = partners[0]["partner_id"] if partners else None
        all_orders = db.scan("orders")
        orders = [o for o in all_orders if partner_id and o.get("delivery_partner_id") == partner_id]
    else:
        orders = []

    if status_filter == "pending":
        orders = [o for o in orders if o.get("order_status") in ("placed", "accepted", "preparing", "ready_for_pickup", "out_for_delivery")]
    elif status_filter == "completed":
        orders = [o for o in orders if o.get("order_status") in ("delivered", "cancelled", "rejected")]
    elif status_filter and status_filter != "all":
        orders = [o for o in orders if o.get("order_status") == status_filter]

    orders.sort(key=lambda o: o.get("created_at", ""), reverse=True)
    return jsonify({"orders": orders, "count": len(orders)}), 200


@order_bp.route("/<order_id>", methods=["GET"])
@jwt_required()
def get_order(order_id: str):
    user_id = get_jwt_identity()
    role = get_jwt().get("role")
    order = db.get("orders", "order_id", order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404

    if role == "customer" and order.get("customer_id") != user_id:
        return jsonify({"error": "Unauthorized"}), 403
    if role == "restaurant_owner":
        rest = db.get("restaurants", "restaurant_id", order["restaurant_id"])
        if not rest or rest.get("owner_id") != user_id:
            return jsonify({"error": "Unauthorized"}), 403

    return jsonify({"order": order}), 200


@order_bp.route("/<order_id>/status", methods=["PUT"])
@role_required("restaurant_owner")
def update_order_status_by_owner(order_id: str):
    owner_id = get_jwt_identity()
    order = db.get("orders", "order_id", order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404

    rest = db.get("restaurants", "restaurant_id", order["restaurant_id"])
    if not rest or rest.get("owner_id") != owner_id:
        return jsonify({"error": "You do not own the restaurant for this order"}), 403

    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip()
    current = order.get("order_status")
    allowed_next = OWNER_TRANSITIONS.get(current, ())

    if new_status not in allowed_next:
        return (
            jsonify(
                {
                    "error": f"Cannot transition order from '{current}' to '{new_status}'",
                    "allowed_next": list(allowed_next),
                }
            ),
            400,
        )

    now = utc_now_iso()
    note = (data.get("note") or f"Status updated to {new_status.replace('_', ' ')}").strip()
    history = list(order.get("status_history") or [])
    history.append(
        {
            "status": new_status,
            "timestamp": now,
            "note": note,
            "updated_by": "restaurant_owner",
        }
    )

    updates = {
        "order_status": new_status,
        "status_history": history,
        "updated_at": now,
    }
    if new_status == "rejected" and order.get("payment_status") == "paid":
        updates["payment_status"] = "refunded"

    updated = db.update("orders", "order_id", order_id, updates)
    event_type = EVENT_BY_STATUS.get(new_status)
    sns_result = None
    if event_type:
        targets = [order.get("customer_id")]
        if new_status == "ready_for_pickup":
            partners = db.scan("delivery_partners", {"is_available": True})
            targets.extend([p["user_id"] for p in partners])
        sns_result = sns_service.publish_order_event(event_type, updated, target_user_ids=targets)

    return jsonify({"order": updated, "notification": sns_result}), 200


@order_bp.route("/<order_id>/cancel", methods=["POST"])
@role_required("customer")
def cancel_order(order_id: str):
    user_id = get_jwt_identity()
    order = db.get("orders", "order_id", order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404
    if order.get("customer_id") != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    if order.get("order_status") not in ("placed", "accepted"):
        return (
            jsonify(
                {
                    "error": "Cancellation is only permitted before food preparation begins",
                    "current_status": order.get("order_status"),
                }
            ),
            400,
        )

    data = request.get_json(silent=True) or {}
    reason = (data.get("reason") or "Cancelled by customer").strip()
    now = utc_now_iso()
    history = list(order.get("status_history") or [])
    history.append(
        {
            "status": "cancelled",
            "timestamp": now,
            "note": reason,
            "updated_by": "customer",
        }
    )

    updates = {
        "order_status": "cancelled",
        "cancellation_reason": reason,
        "status_history": history,
        "updated_at": now,
    }
    if order.get("payment_status") == "paid":
        updates["payment_status"] = "refunded"

    updated = db.update("orders", "order_id", order_id, updates)
    rest = db.get("restaurants", "restaurant_id", order["restaurant_id"])
    targets = [user_id]
    if rest and rest.get("owner_id"):
        targets.append(rest["owner_id"])

    extra = "Your payment will be refunded shortly." if updates.get("payment_status") == "refunded" else ""
    sns_result = sns_service.publish_order_event(
        "ORDER_CANCELLED", updated, target_user_ids=targets, extra=extra
    )
    return jsonify({"order": updated, "notification": sns_result}), 200


SIMULATION_SEQUENCE = [
    ("placed", "accepted", "ORDER_ACCEPTED", "Accepted by restaurant"),
    ("accepted", "preparing", "ORDER_PREPARING", "Chef started preparing your meal"),
    ("preparing", "ready_for_pickup", "ORDER_READY", "Packed and ready for delivery partner"),
    ("ready_for_pickup", "out_for_delivery", "OUT_FOR_DELIVERY", "Picked up and out for delivery"),
    ("out_for_delivery", "delivered", "ORDER_DELIVERED", "Delivered at your doorstep"),
]


@order_bp.route("/<order_id>/simulate-next", methods=["POST"])
@role_required("customer")
def simulate_next_order_step(order_id: str):
    """Advance an active order by one step for live customer tracking demonstration."""
    user_id = get_jwt_identity()
    order = db.get("orders", "order_id", order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404
    if order.get("customer_id") != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    current = order.get("order_status")
    step = next((s for s in SIMULATION_SEQUENCE if s[0] == current), None)
    if not step:
        return jsonify({"error": f"Order in '{current}' state cannot advance further"}), 400

    _, next_status, event_type, note = step
    now = utc_now_iso()
    history = list(order.get("status_history") or [])
    updates = {
        "order_status": next_status,
        "updated_at": now,
    }

    if next_status == "out_for_delivery" and not order.get("delivery_partner_id"):
        partners = db.scan("delivery_partners")
        partner = partners[0] if partners else None
        if partner:
            updates["delivery_partner_id"] = partner["partner_id"]
            updates["delivery_partner_name"] = partner["name"]
            updates["delivery_partner_phone"] = partner.get("phone", "+91 98450 55667")
            note = f"{partner['name']} picked up your order and is on the way!"

    if next_status == "delivered" and order.get("payment_status") == "pending":
        updates["payment_status"] = "paid"
        updates["transaction_id"] = generate_id("txn")

    history.append(
        {
            "status": next_status,
            "timestamp": now,
            "note": note,
            "updated_by": "live_tracker_sim",
        }
    )
    updates["status_history"] = history

    updated = db.update("orders", "order_id", order_id, updates)
    sns_result = sns_service.publish_order_event(
        event_type, updated, target_user_ids=[user_id]
    )
    return jsonify({"order": updated, "notification": sns_result}), 200
