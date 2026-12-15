from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required

from models.schemas import (
    ROLES,
    generate_id,
    is_valid_email,
    sanitize_user,
    utc_now_iso,
)
from services.auth_service import hash_password, verify_password
from services.dynamodb_service import db

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = (data.get("role") or "customer").strip()
    phone = (data.get("phone") or "").strip()
    location = (data.get("selected_location") or "Indiranagar, Bengaluru").strip()

    if not name or len(name) < 2:
        return jsonify({"error": "Name must be at least 2 characters"}), 400
    if not is_valid_email(email):
        return jsonify({"error": "Please provide a valid email address"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    if role not in ROLES:
        return jsonify({"error": f"Role must be one of: {', '.join(ROLES)}"}), 400

    existing = db.query_index("users", "email-index", "email", email)
    if existing:
        return jsonify({"error": "An account with this email already exists"}), 409

    now = utc_now_iso()
    user_id = generate_id("user")
    addresses = []
    if role == "customer" and data.get("address"):
        addresses.append(
            {
                "address_id": generate_id("addr"),
                "label": "Home",
                "street": str(data.get("address")).strip(),
                "city": (data.get("city") or "Bengaluru").strip(),
                "state": (data.get("state") or "Karnataka").strip(),
                "pincode": (data.get("pincode") or "560038").strip(),
                "landmark": (data.get("landmark") or "").strip(),
                "is_default": True,
            }
        )

    user = {
        "user_id": user_id,
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": role,
        "phone": phone,
        "selected_location": location,
        "addresses": addresses,
        "created_at": now,
    }
    db.put("users", "user_id", user)

    # Auto-provision Restaurant or DeliveryPartner profile for respective roles
    if role == "restaurant_owner":
        rest_name = (data.get("restaurant_name") or f"{name}'s Kitchen").strip()
        cuisines = data.get("cuisine_types") or ["North Indian", "Fast Food"]
        if isinstance(cuisines, str):
            cuisines = [c.strip() for c in cuisines.split(",") if c.strip()]
        restaurant = {
            "restaurant_id": generate_id("rest"),
            "owner_id": user_id,
            "name": rest_name,
            "description": (data.get("restaurant_description") or "Freshly prepared meals delivered fast.").strip(),
            "cuisine_types": cuisines,
            "address": (data.get("restaurant_address") or location).strip(),
            "city": (data.get("city") or "Bengaluru").strip(),
            "area": (data.get("area") or "Central").strip(),
            "phone": phone or "+91 80 0000 0000",
            "image_url": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80",
            "rating": 4.5,
            "total_reviews": 0,
            "avg_delivery_time": "25-35 mins",
            "delivery_fee": 35.0,
            "min_order": 149.0,
            "cost_for_two": 500,
            "is_open": True,
            "is_featured": False,
            "offer_badge": "New on CraveCloud",
            "created_at": now,
        }
        db.put("restaurants", "restaurant_id", restaurant)

    elif role == "delivery_partner":
        partner = {
            "partner_id": generate_id("partner"),
            "user_id": user_id,
            "name": name,
            "phone": phone or "+91 90000 00000",
            "vehicle_type": (data.get("vehicle_type") or "Two-Wheeler").strip(),
            "vehicle_number": (data.get("vehicle_number") or "KA-01-XX-0001").strip(),
            "current_zone": location,
            "is_available": True,
            "active_order_id": None,
            "total_deliveries": 0,
            "total_earnings": 0.0,
            "rating": 5.0,
            "created_at": now,
        }
        db.put("delivery_partners", "partner_id", partner)

    token = create_access_token(
        identity=user_id,
        additional_claims={"role": role, "email": email, "name": name},
    )
    return jsonify({"token": token, "user": sanitize_user(user)}), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    matches = db.query_index("users", "email-index", "email", email)
    if not matches:
        return jsonify({"error": "Invalid email or password"}), 401

    user = matches[0]
    if not verify_password(password, user.get("password_hash", "")):
        return jsonify({"error": "Invalid email or password"}), 401

    token = create_access_token(
        identity=user["user_id"],
        additional_claims={
            "role": user["role"],
            "email": user["email"],
            "name": user["name"],
        },
    )
    return jsonify({"token": token, "user": sanitize_user(user)}), 200


@auth_bp.route("/me", methods=["GET"])
@jwt_required()
def get_me():
    user_id = get_jwt_identity()
    user = db.get("users", "user_id", user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404
    return jsonify({"user": sanitize_user(user)}), 200


@auth_bp.route("/profile", methods=["PUT"])
@jwt_required()
def update_profile():
    user_id = get_jwt_identity()
    user = db.get("users", "user_id", user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}
    updates = {}
    if "name" in data and str(data["name"]).strip():
        updates["name"] = str(data["name"]).strip()
    if "phone" in data:
        updates["phone"] = str(data["phone"]).strip()
    if "selected_location" in data and str(data["selected_location"]).strip():
        updates["selected_location"] = str(data["selected_location"]).strip()

    updated = db.update("users", "user_id", user_id, updates)
    return jsonify({"user": sanitize_user(updated)}), 200


@auth_bp.route("/addresses", methods=["POST"])
@jwt_required()
def add_address():
    user_id = get_jwt_identity()
    user = db.get("users", "user_id", user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}
    street = (data.get("street") or "").strip()
    city = (data.get("city") or "").strip()
    pincode = (data.get("pincode") or "").strip()

    if not street or not city or not pincode:
        return jsonify({"error": "Street, city, and pincode are required"}), 400

    addresses = list(user.get("addresses") or [])
    is_default = bool(data.get("is_default")) or len(addresses) == 0
    if is_default:
        for addr in addresses:
            addr["is_default"] = False

    new_addr = {
        "address_id": generate_id("addr"),
        "label": (data.get("label") or "Home").strip(),
        "street": street,
        "city": city,
        "state": (data.get("state") or "Karnataka").strip(),
        "pincode": pincode,
        "landmark": (data.get("landmark") or "").strip(),
        "is_default": is_default,
    }
    addresses.append(new_addr)
    updated = db.update("users", "user_id", user_id, {"addresses": addresses})
    return jsonify({"address": new_addr, "user": sanitize_user(updated)}), 201


@auth_bp.route("/addresses/<address_id>", methods=["PUT"])
@jwt_required()
def update_address(address_id: str):
    user_id = get_jwt_identity()
    user = db.get("users", "user_id", user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}
    addresses = list(user.get("addresses") or [])
    target = next((a for a in addresses if a.get("address_id") == address_id), None)
    if not target:
        return jsonify({"error": "Address not found"}), 404

    if data.get("is_default"):
        for addr in addresses:
            addr["is_default"] = False

    for field in ("label", "street", "city", "state", "pincode", "landmark"):
        if field in data:
            target[field] = str(data[field]).strip()
    if "is_default" in data:
        target["is_default"] = bool(data["is_default"])

    updated = db.update("users", "user_id", user_id, {"addresses": addresses})
    return jsonify({"address": target, "user": sanitize_user(updated)}), 200


@auth_bp.route("/addresses/<address_id>", methods=["DELETE"])
@jwt_required()
def delete_address(address_id: str):
    user_id = get_jwt_identity()
    user = db.get("users", "user_id", user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    addresses = [a for a in (user.get("addresses") or []) if a.get("address_id") != address_id]
    if addresses and not any(a.get("is_default") for a in addresses):
        addresses[0]["is_default"] = True
    updated = db.update("users", "user_id", user_id, {"addresses": addresses})
    return jsonify({"user": sanitize_user(updated)}), 200
