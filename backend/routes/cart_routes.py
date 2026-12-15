from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from models.schemas import COUPONS, calculate_bill, utc_now_iso
from services.dynamodb_service import db

cart_bp = Blueprint("cart", __name__, url_prefix="/api/cart")


def _build_cart_response(cart: dict):
    if not cart or not cart.get("items"):
        return {
            "restaurant_id": None,
            "restaurant_name": None,
            "items": [],
            "coupon_code": None,
            "bill": calculate_bill([]),
            "available_coupons": list(COUPONS.values()),
        }
    rest = db.get("restaurants", "restaurant_id", cart.get("restaurant_id", ""))
    delivery_fee = float(rest.get("delivery_fee", 35.0)) if rest else 35.0
    bill = calculate_bill(cart["items"], delivery_fee=delivery_fee, coupon_code=cart.get("coupon_code"))
    return {
        "restaurant_id": cart.get("restaurant_id"),
        "restaurant_name": rest.get("name") if rest else cart.get("restaurant_name"),
        "items": cart["items"],
        "coupon_code": bill["coupon_code"],
        "bill": bill,
        "available_coupons": list(COUPONS.values()),
    }


@cart_bp.route("", methods=["GET"])
@jwt_required()
def get_cart():
    user_id = get_jwt_identity()
    cart = db.get("carts", "user_id", user_id)
    return jsonify(_build_cart_response(cart)), 200


@cart_bp.route("/items", methods=["POST"])
@jwt_required()
def add_to_cart():
    user_id = get_jwt_identity()
    data = request.get_json(silent=True) or {}
    food_id = (data.get("food_id") or "").strip()
    quantity = int(data.get("quantity", 1))
    replace_cart = bool(data.get("replace_cart", False))

    if not food_id or quantity < 1:
        return jsonify({"error": "Valid food_id and quantity >= 1 required"}), 400

    food = db.get("food_items", "food_id", food_id)
    if not food:
        return jsonify({"error": "Food item not found"}), 404
    if not food.get("is_available", True):
        return jsonify({"error": "This item is currently unavailable"}), 400

    rest = db.get("restaurants", "restaurant_id", food["restaurant_id"])
    if not rest or not rest.get("is_open", True):
        return jsonify({"error": "This restaurant is currently closed"}), 400

    cart = db.get("carts", "user_id", user_id) or {"user_id": user_id, "items": []}
    existing_rest_id = cart.get("restaurant_id")

    if existing_rest_id and existing_rest_id != food["restaurant_id"] and cart.get("items") and not replace_cart:
        return (
            jsonify(
                {
                    "error": "Your cart contains items from another restaurant",
                    "conflict": True,
                    "current_restaurant_name": cart.get("restaurant_name", "another restaurant"),
                    "new_restaurant_name": rest.get("name"),
                }
            ),
            409,
        )

    if existing_rest_id != food["restaurant_id"]:
        cart["items"] = []
        cart["coupon_code"] = None

    cart["restaurant_id"] = food["restaurant_id"]
    cart["restaurant_name"] = rest.get("name")

    items = list(cart.get("items") or [])
    existing_item = next((i for i in items if i["food_id"] == food_id), None)
    if existing_item:
        existing_item["quantity"] += quantity
        existing_item["price"] = float(food["price"])
    else:
        items.append(
            {
                "food_id": food["food_id"],
                "name": food["name"],
                "price": float(food["price"]),
                "quantity": quantity,
                "image_url": food.get("image_url"),
                "is_veg": bool(food.get("is_veg", True)),
            }
        )

    cart["items"] = items
    cart["updated_at"] = utc_now_iso()
    db.put("carts", "user_id", cart)
    return jsonify(_build_cart_response(cart)), 200


@cart_bp.route("/items/<food_id>", methods=["PUT"])
@jwt_required()
def update_cart_item(food_id: str):
    user_id = get_jwt_identity()
    data = request.get_json(silent=True) or {}
    if "quantity" not in data:
        return jsonify({"error": "quantity is required"}), 400
    quantity = int(data["quantity"])

    cart = db.get("carts", "user_id", user_id)
    if not cart or not cart.get("items"):
        return jsonify({"error": "Cart is empty"}), 404

    items = list(cart["items"])
    if quantity <= 0:
        items = [i for i in items if i["food_id"] != food_id]
    else:
        found = False
        for i in items:
            if i["food_id"] == food_id:
                i["quantity"] = quantity
                found = True
                break
        if not found:
            return jsonify({"error": "Item not in cart"}), 404

    if not items:
        db.delete("carts", "user_id", user_id)
        return jsonify(_build_cart_response(None)), 200

    cart["items"] = items
    cart["updated_at"] = utc_now_iso()
    db.put("carts", "user_id", cart)
    return jsonify(_build_cart_response(cart)), 200


@cart_bp.route("/items/<food_id>", methods=["DELETE"])
@jwt_required()
def remove_cart_item(food_id: str):
    user_id = get_jwt_identity()
    cart = db.get("carts", "user_id", user_id)
    if not cart:
        return jsonify(_build_cart_response(None)), 200

    items = [i for i in (cart.get("items") or []) if i["food_id"] != food_id]
    if not items:
        db.delete("carts", "user_id", user_id)
        return jsonify(_build_cart_response(None)), 200

    cart["items"] = items
    cart["updated_at"] = utc_now_iso()
    db.put("carts", "user_id", cart)
    return jsonify(_build_cart_response(cart)), 200


@cart_bp.route("", methods=["DELETE"])
@jwt_required()
def clear_cart():
    user_id = get_jwt_identity()
    db.delete("carts", "user_id", user_id)
    return jsonify(_build_cart_response(None)), 200


@cart_bp.route("/coupon", methods=["POST"])
@jwt_required()
def apply_coupon():
    user_id = get_jwt_identity()
    data = request.get_json(silent=True) or {}
    code = (data.get("coupon_code") or "").strip().upper()
    if code not in COUPONS:
        return jsonify({"error": f"Invalid coupon code '{code}'"}), 400

    cart = db.get("carts", "user_id", user_id)
    if not cart or not cart.get("items"):
        return jsonify({"error": "Add items to your cart before applying a coupon"}), 400

    rest = db.get("restaurants", "restaurant_id", cart.get("restaurant_id", ""))
    delivery_fee = float(rest.get("delivery_fee", 35.0)) if rest else 35.0
    bill = calculate_bill(cart["items"], delivery_fee=delivery_fee, coupon_code=code)
    if not bill["coupon_code"]:
        return jsonify({"error": bill["coupon_message"] or "Coupon requirements not met"}), 400

    cart["coupon_code"] = code
    cart["updated_at"] = utc_now_iso()
    db.put("carts", "user_id", cart)
    return jsonify(_build_cart_response(cart)), 200


@cart_bp.route("/coupon", methods=["DELETE"])
@jwt_required()
def remove_coupon():
    user_id = get_jwt_identity()
    cart = db.get("carts", "user_id", user_id)
    if cart:
        cart["coupon_code"] = None
        cart["updated_at"] = utc_now_iso()
        db.put("carts", "user_id", cart)
    return jsonify(_build_cart_response(cart)), 200
