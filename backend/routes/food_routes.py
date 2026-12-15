import os
import uuid
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity
from werkzeug.utils import secure_filename

from config.settings import Config
from models.schemas import generate_id, utc_now_iso
from services.auth_service import role_required
from services.dynamodb_service import db

food_bp = Blueprint("foods", __name__, url_prefix="/api/foods")


def _allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in Config.ALLOWED_EXTENSIONS


@food_bp.route("", methods=["GET"])
def list_foods():
    q = (request.args.get("q") or "").strip().lower()
    category = (request.args.get("category") or "").strip().lower()
    restaurant_id = (request.args.get("restaurant_id") or "").strip()
    is_veg = request.args.get("is_veg")
    min_price = request.args.get("min_price", type=float)
    max_price = request.args.get("max_price", type=float)
    min_rating = request.args.get("min_rating", type=float)
    available_only = request.args.get("available_only", "true") == "true"

    if restaurant_id:
        items = db.query_index("food_items", "restaurant_id-index", "restaurant_id", restaurant_id)
    else:
        items = db.scan("food_items")

    restaurants = {r["restaurant_id"]: r for r in db.scan("restaurants")}

    filtered = []
    for item in items:
        if available_only and not item.get("is_available", True):
            continue
        if q:
            haystack = f"{item.get('name', '')} {item.get('description', '')} {item.get('category', '')}".lower()
            if q not in haystack:
                continue
        if category and category != "all" and category != (item.get("category") or "").lower():
            continue
        if is_veg == "true" and not item.get("is_veg", False):
            continue
        if is_veg == "false" and item.get("is_veg", False):
            continue
        price = float(item.get("price", 0))
        if min_price is not None and price < min_price:
            continue
        if max_price is not None and price > max_price:
            continue
        if min_rating is not None and float(item.get("rating", 0)) < min_rating:
            continue

        rest = restaurants.get(item.get("restaurant_id"), {})
        enriched = dict(item)
        enriched["restaurant_name"] = rest.get("name", "Restaurant")
        enriched["restaurant_area"] = rest.get("area", "")
        filtered.append(enriched)

    filtered.sort(key=lambda x: float(x.get("rating", 0)), reverse=True)
    return jsonify({"foods": filtered, "count": len(filtered)}), 200


@food_bp.route("", methods=["POST"])
@role_required("restaurant_owner")
def create_food_item():
    owner_id = get_jwt_identity()
    data = request.get_json(silent=True) or {}
    restaurant_id = (data.get("restaurant_id") or "").strip()
    name = (data.get("name") or "").strip()
    price = data.get("price")

    if not restaurant_id or not name or price is None:
        return jsonify({"error": "restaurant_id, name, and price are required"}), 400

    rest = db.get("restaurants", "restaurant_id", restaurant_id)
    if not rest:
        return jsonify({"error": "Restaurant not found"}), 404
    if rest.get("owner_id") != owner_id:
        return jsonify({"error": "You can only add food items to your own restaurant"}), 403

    try:
        price_val = round(float(price), 2)
        if price_val <= 0:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"error": "Price must be a positive number"}), 400

    tags = data.get("tags") or []
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(",") if t.strip()]

    item = {
        "food_id": generate_id("food"),
        "restaurant_id": restaurant_id,
        "name": name,
        "description": (data.get("description") or "").strip(),
        "category": (data.get("category") or "Main Course").strip(),
        "price": price_val,
        "original_price": float(data.get("original_price") or price_val),
        "image_url": (
            data.get("image_url")
            or "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=700&q=80"
        ),
        "is_veg": bool(data.get("is_veg", True)),
        "is_available": bool(data.get("is_available", True)),
        "preparation_time": int(data.get("preparation_time", 15)),
        "rating": 4.5,
        "tags": tags,
        "created_at": utc_now_iso(),
    }
    db.put("food_items", "food_id", item)
    return jsonify({"food": item}), 201


@food_bp.route("/<food_id>", methods=["PUT"])
@role_required("restaurant_owner")
def update_food_item(food_id: str):
    owner_id = get_jwt_identity()
    item = db.get("food_items", "food_id", food_id)
    if not item:
        return jsonify({"error": "Food item not found"}), 404

    rest = db.get("restaurants", "restaurant_id", item["restaurant_id"])
    if not rest or rest.get("owner_id") != owner_id:
        return jsonify({"error": "You do not have permission to edit this item"}), 403

    data = request.get_json(silent=True) or {}
    updates = {}
    for field in ("name", "description", "category", "image_url"):
        if field in data:
            updates[field] = str(data[field]).strip()
    if "price" in data:
        price_val = round(float(data["price"]), 2)
        if price_val <= 0:
            return jsonify({"error": "Price must be greater than zero"}), 400
        updates["price"] = price_val
    if "original_price" in data:
        updates["original_price"] = round(float(data["original_price"]), 2)
    if "preparation_time" in data:
        updates["preparation_time"] = max(1, int(data["preparation_time"]))
    if "is_veg" in data:
        updates["is_veg"] = bool(data["is_veg"])
    if "is_available" in data:
        updates["is_available"] = bool(data["is_available"])
    if "tags" in data:
        tags = data["tags"]
        if isinstance(tags, str):
            tags = [t.strip() for t in tags.split(",") if t.strip()]
        updates["tags"] = tags

    updated = db.update("food_items", "food_id", food_id, updates)
    return jsonify({"food": updated}), 200


@food_bp.route("/<food_id>", methods=["DELETE"])
@role_required("restaurant_owner")
def delete_food_item(food_id: str):
    owner_id = get_jwt_identity()
    item = db.get("food_items", "food_id", food_id)
    if not item:
        return jsonify({"error": "Food item not found"}), 404

    rest = db.get("restaurants", "restaurant_id", item["restaurant_id"])
    if not rest or rest.get("owner_id") != owner_id:
        return jsonify({"error": "You do not have permission to delete this item"}), 403

    db.delete("food_items", "food_id", food_id)
    return jsonify({"message": "Food item deleted"}), 200


@food_bp.route("/upload-image", methods=["POST"])
@role_required("restaurant_owner")
def upload_food_image():
    if "image" not in request.files:
        return jsonify({"error": "No image file provided under 'image' field"}), 400
    file = request.files["image"]
    if not file or not file.filename:
        return jsonify({"error": "Empty filename"}), 400
    if not _allowed_file(file.filename):
        return jsonify({"error": "Unsupported file type. Allowed: png, jpg, jpeg, webp, gif"}), 400

    os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
    ext = secure_filename(file.filename).rsplit(".", 1)[1].lower()
    filename = f"food_{uuid.uuid4().hex[:12]}.{ext}"
    file.save(os.path.join(Config.UPLOAD_FOLDER, filename))
    return jsonify({"image_url": f"/uploads/{filename}"}), 201
