from collections import defaultdict
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity

from models.schemas import generate_id, utc_now_iso
from services.auth_service import role_required
from services.dynamodb_service import db

restaurant_bp = Blueprint("restaurants", __name__, url_prefix="/api/restaurants")


@restaurant_bp.route("", methods=["GET"])
def list_restaurants():
    q = (request.args.get("q") or "").strip().lower()
    category = (request.args.get("category") or "").strip().lower()
    city = (request.args.get("city") or "").strip().lower()
    min_rating = request.args.get("min_rating", type=float)
    max_price = request.args.get("max_price", type=float)
    is_veg = request.args.get("is_veg")
    sort_by = (request.args.get("sort_by") or "rating").strip()

    restaurants = db.scan("restaurants")
    all_foods = db.scan("food_items")
    foods_by_rest = defaultdict(list)
    for item in all_foods:
        foods_by_rest[item["restaurant_id"]].append(item)

    results = []
    for rest in restaurants:
        rest_foods = foods_by_rest.get(rest["restaurant_id"], [])

        if city and city not in (rest.get("city") or "").lower() and city not in (rest.get("area") or "").lower():
            continue

        if min_rating is not None and float(rest.get("rating", 0)) < min_rating:
            continue

        if category and category != "all":
            cuisines_match = any(category in c.lower() for c in rest.get("cuisine_types", []))
            items_match = any(category in (f.get("category") or "").lower() for f in rest_foods)
            if not cuisines_match and not items_match:
                continue

        if is_veg == "true":
            if not any(f.get("is_veg") and f.get("is_available", True) for f in rest_foods):
                continue

        if max_price is not None:
            available_prices = [float(f.get("price", 0)) for f in rest_foods if f.get("is_available", True)]
            if available_prices and min(available_prices) > max_price:
                continue

        matching_items = []
        if q:
            rest_text = " ".join(
                [
                    rest.get("name", ""),
                    rest.get("description", ""),
                    rest.get("area", ""),
                    " ".join(rest.get("cuisine_types", [])),
                ]
            ).lower()
            matching_items = [
                f
                for f in rest_foods
                if q in f.get("name", "").lower()
                or q in f.get("description", "").lower()
                or q in f.get("category", "").lower()
            ]
            if q not in rest_text and not matching_items:
                continue

        enriched = dict(rest)
        enriched["menu_count"] = len([f for f in rest_foods if f.get("is_available", True)])
        if matching_items:
            enriched["matching_items"] = matching_items[:4]
        results.append(enriched)

    if sort_by == "rating":
        results.sort(key=lambda r: float(r.get("rating", 0)), reverse=True)
    elif sort_by == "cost_low":
        results.sort(key=lambda r: float(r.get("cost_for_two", 500)))
    elif sort_by == "cost_high":
        results.sort(key=lambda r: float(r.get("cost_for_two", 500)), reverse=True)
    elif sort_by == "delivery_time":
        results.sort(key=lambda r: int(str(r.get("avg_delivery_time", "30")).split("-")[0]))

    return jsonify({"restaurants": results, "count": len(results)}), 200


@restaurant_bp.route("/<restaurant_id>", methods=["GET"])
def get_restaurant(restaurant_id: str):
    rest = db.get("restaurants", "restaurant_id", restaurant_id)
    if not rest:
        return jsonify({"error": "Restaurant not found"}), 404

    menu = db.query_index("food_items", "restaurant_id-index", "restaurant_id", restaurant_id)
    reviews = db.query_index("reviews", "restaurant_id-index", "restaurant_id", restaurant_id)
    reviews.sort(key=lambda r: r.get("created_at", ""), reverse=True)
    return jsonify({"restaurant": rest, "menu": menu, "reviews": reviews}), 200


@restaurant_bp.route("/owner/me", methods=["GET"])
@role_required("restaurant_owner")
def get_owner_restaurants():
    owner_id = get_jwt_identity()
    restaurants = db.query_index("restaurants", "owner_id-index", "owner_id", owner_id)
    return jsonify({"restaurants": restaurants}), 200


@restaurant_bp.route("", methods=["POST"])
@role_required("restaurant_owner")
def create_restaurant():
    owner_id = get_jwt_identity()
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify({"error": "Restaurant name is required"}), 400

    cuisines = data.get("cuisine_types") or ["Multi-Cuisine"]
    if isinstance(cuisines, str):
        cuisines = [c.strip() for c in cuisines.split(",") if c.strip()]

    restaurant = {
        "restaurant_id": generate_id("rest"),
        "owner_id": owner_id,
        "name": name,
        "description": (data.get("description") or "").strip(),
        "cuisine_types": cuisines,
        "address": (data.get("address") or "").strip(),
        "city": (data.get("city") or "Bengaluru").strip(),
        "area": (data.get("area") or "Central").strip(),
        "phone": (data.get("phone") or "").strip(),
        "image_url": (
            data.get("image_url")
            or "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80"
        ),
        "rating": 4.5,
        "total_reviews": 0,
        "avg_delivery_time": (data.get("avg_delivery_time") or "25-35 mins").strip(),
        "delivery_fee": float(data.get("delivery_fee", 35.0)),
        "min_order": float(data.get("min_order", 149.0)),
        "cost_for_two": int(data.get("cost_for_two", 500)),
        "is_open": bool(data.get("is_open", True)),
        "is_featured": False,
        "offer_badge": (data.get("offer_badge") or "Fresh Kitchen").strip(),
        "created_at": utc_now_iso(),
    }
    db.put("restaurants", "restaurant_id", restaurant)
    return jsonify({"restaurant": restaurant}), 201


@restaurant_bp.route("/<restaurant_id>", methods=["PUT"])
@role_required("restaurant_owner")
def update_restaurant(restaurant_id: str):
    owner_id = get_jwt_identity()
    rest = db.get("restaurants", "restaurant_id", restaurant_id)
    if not rest:
        return jsonify({"error": "Restaurant not found"}), 404
    if rest.get("owner_id") != owner_id:
        return jsonify({"error": "You do not own this restaurant"}), 403

    data = request.get_json(silent=True) or {}
    updates = {}
    for field in ("name", "description", "address", "city", "area", "phone", "image_url", "avg_delivery_time", "offer_badge"):
        if field in data:
            updates[field] = str(data[field]).strip()
    if "cuisine_types" in data:
        cuisines = data["cuisine_types"]
        if isinstance(cuisines, str):
            cuisines = [c.strip() for c in cuisines.split(",") if c.strip()]
        updates["cuisine_types"] = cuisines
    for num_field in ("delivery_fee", "min_order"):
        if num_field in data:
            updates[num_field] = max(0.0, float(data[num_field]))
    if "cost_for_two" in data:
        updates["cost_for_two"] = max(50, int(data["cost_for_two"]))
    if "is_open" in data:
        updates["is_open"] = bool(data["is_open"])

    updated = db.update("restaurants", "restaurant_id", restaurant_id, updates)
    return jsonify({"restaurant": updated}), 200


@restaurant_bp.route("/owner/analytics", methods=["GET"])
@role_required("restaurant_owner")
def owner_analytics():
    owner_id = get_jwt_identity()
    my_restaurants = db.query_index("restaurants", "owner_id-index", "owner_id", owner_id)
    rest_ids = {r["restaurant_id"] for r in my_restaurants}
    requested_rest_id = request.args.get("restaurant_id")
    if requested_rest_id and requested_rest_id in rest_ids:
        target_ids = {requested_rest_id}
    else:
        target_ids = rest_ids

    all_orders = []
    for rid in target_ids:
        all_orders.extend(db.query_index("orders", "restaurant_id-index", "restaurant_id", rid))

    total_revenue = 0.0
    status_counts = defaultdict(int)
    item_sales = defaultdict(lambda: {"name": "", "quantity": 0, "revenue": 0.0})
    daily_revenue = defaultdict(float)

    for order in all_orders:
        status = order.get("order_status", "placed")
        status_counts[status] += 1
        if status not in ("cancelled", "rejected"):
            order_rev = float(order.get("subtotal", 0)) - float(order.get("discount_amount", 0))
            total_revenue += max(0.0, order_rev)
            day = str(order.get("created_at", ""))[:10] or "Unknown"
            daily_revenue[day] += max(0.0, order_rev)
            for item in order.get("items", []):
                fid = item.get("food_id")
                item_sales[fid]["name"] = item.get("name", "Dish")
                qty = int(item.get("quantity", 0))
                item_sales[fid]["quantity"] += qty
                item_sales[fid]["revenue"] += round(float(item.get("price", 0)) * qty, 2)

    top_items = sorted(item_sales.values(), key=lambda x: x["quantity"], reverse=True)[:5]
    daily_series = [
        {"date": k, "revenue": round(v, 2)}
        for k, v in sorted(daily_revenue.items())
    ]

    pending_statuses = ("placed", "accepted", "preparing", "ready_for_pickup")
    pending_count = sum(status_counts[s] for s in pending_statuses)
    completed_count = status_counts["delivered"]
    avg_rating = (
        round(sum(float(r.get("rating", 4.5)) for r in my_restaurants) / len(my_restaurants), 2)
        if my_restaurants
        else 0.0
    )

    return jsonify(
        {
            "summary": {
                "total_revenue": round(total_revenue, 2),
                "total_orders": len(all_orders),
                "pending_orders": pending_count,
                "completed_orders": completed_count,
                "cancelled_orders": status_counts["cancelled"] + status_counts["rejected"],
                "avg_rating": avg_rating,
            },
            "status_breakdown": dict(status_counts),
            "top_items": top_items,
            "daily_revenue": daily_series,
        }
    ), 200
