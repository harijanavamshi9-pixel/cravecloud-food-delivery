from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity

from models.schemas import generate_id, utc_now_iso
from services.auth_service import role_required
from services.dynamodb_service import db

review_bp = Blueprint("reviews", __name__, url_prefix="/api/reviews")


@review_bp.route("/restaurant/<restaurant_id>", methods=["GET"])
def get_restaurant_reviews(restaurant_id: str):
    reviews = db.query_index("reviews", "restaurant_id-index", "restaurant_id", restaurant_id)
    reviews.sort(key=lambda r: r.get("created_at", ""), reverse=True)
    return jsonify({"reviews": reviews, "count": len(reviews)}), 200


@review_bp.route("", methods=["POST"])
@role_required("customer")
def create_review():
    user_id = get_jwt_identity()
    user = db.get("users", "user_id", user_id)
    data = request.get_json(silent=True) or {}

    order_id = (data.get("order_id") or "").strip()
    rating = data.get("rating")
    comment = (data.get("comment") or "").strip()

    if not order_id or rating is None:
        return jsonify({"error": "order_id and rating are required"}), 400

    try:
        rating_val = int(rating)
        if not (1 <= rating_val <= 5):
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"error": "Rating must be an integer between 1 and 5"}), 400

    order = db.get("orders", "order_id", order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404
    if order.get("customer_id") != user_id:
        return jsonify({"error": "Unauthorized"}), 403
    if order.get("order_status") != "delivered":
        return jsonify({"error": "You can only review delivered orders"}), 400
    if order.get("is_reviewed"):
        return jsonify({"error": "You have already reviewed this order"}), 409

    review = {
        "review_id": generate_id("rev"),
        "restaurant_id": order["restaurant_id"],
        "order_id": order_id,
        "customer_id": user_id,
        "customer_name": user.get("name", "Customer") if user else "Customer",
        "rating": rating_val,
        "food_quality_rating": int(data.get("food_quality_rating", rating_val)),
        "delivery_rating": int(data.get("delivery_rating", rating_val)),
        "comment": comment,
        "created_at": utc_now_iso(),
    }
    db.put("reviews", "review_id", review)
    db.update("orders", "order_id", order_id, {"is_reviewed": True})

    # Recalculate restaurant rating
    all_reviews = db.query_index("reviews", "restaurant_id-index", "restaurant_id", order["restaurant_id"])
    if all_reviews:
        avg = round(sum(float(r.get("rating", 5)) for r in all_reviews) / len(all_reviews), 2)
        db.update(
            "restaurants",
            "restaurant_id",
            order["restaurant_id"],
            {"rating": avg, "total_reviews": len(all_reviews)},
        )

    return jsonify({"review": review}), 201
