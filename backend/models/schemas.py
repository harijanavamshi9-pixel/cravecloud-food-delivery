import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional


ROLES = ("customer", "restaurant_owner", "delivery_partner")

ORDER_STATUSES = (
    "placed",
    "accepted",
    "preparing",
    "ready_for_pickup",
    "out_for_delivery",
    "delivered",
    "cancelled",
    "rejected",
)

COUPONS = {
    "WELCOME50": {
        "code": "WELCOME50",
        "type": "percent",
        "value": 50,
        "max_discount": 150,
        "min_order": 199,
        "description": "50% off up to Rs.150 on orders above Rs.199",
    },
    "FEAST20": {
        "code": "FEAST20",
        "type": "percent",
        "value": 20,
        "max_discount": 120,
        "min_order": 299,
        "description": "20% off up to Rs.120 on orders above Rs.299",
    },
    "FLAT100": {
        "code": "FLAT100",
        "type": "flat",
        "value": 100,
        "max_discount": 100,
        "min_order": 499,
        "description": "Flat Rs.100 off on orders above Rs.499",
    },
    "FREEDEL": {
        "code": "FREEDEL",
        "type": "free_delivery",
        "value": 0,
        "max_discount": 60,
        "min_order": 149,
        "description": "Free delivery on orders above Rs.149",
    },
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def generate_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def is_valid_email(email: str) -> bool:
    if not email or not isinstance(email, str):
        return False
    return bool(re.match(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$", email.strip()))


def to_dynamodb_safe(obj: Any) -> Any:
    """Convert floats recursively to Decimal for AWS DynamoDB compatibility."""
    if isinstance(obj, float):
        return Decimal(str(round(obj, 2)))
    if isinstance(obj, dict):
        return {k: to_dynamodb_safe(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [to_dynamodb_safe(v) for v in obj]
    return obj


def from_dynamodb_safe(obj: Any) -> Any:
    """Convert DynamoDB Decimals recursively back to int/float for JSON serialization."""
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    if isinstance(obj, dict):
        return {k: from_dynamodb_safe(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [from_dynamodb_safe(v) for v in obj]
    return obj


def sanitize_user(user: Dict[str, Any]) -> Dict[str, Any]:
    """Strip sensitive fields before returning user profile to clients."""
    if not user:
        return {}
    clean = dict(user)
    clean.pop("password_hash", None)
    return clean


def calculate_bill(
    items: List[Dict[str, Any]],
    delivery_fee: float = 35.0,
    coupon_code: Optional[str] = None,
) -> Dict[str, Any]:
    """Server-side authoritative calculation of subtotal, coupon discount, delivery fee, tax, and total."""
    subtotal = round(
        sum(float(item.get("price", 0)) * int(item.get("quantity", 0)) for item in items),
        2,
    )
    if subtotal <= 0:
        return {
            "subtotal": 0.0,
            "discount_amount": 0.0,
            "delivery_fee": 0.0,
            "tax_amount": 0.0,
            "total_amount": 0.0,
            "coupon_code": None,
            "coupon_message": None,
        }

    effective_delivery = float(delivery_fee) if subtotal < 599 else 0.0
    discount_amount = 0.0
    applied_code = None
    coupon_message = None

    if coupon_code:
        code = coupon_code.strip().upper()
        coupon = COUPONS.get(code)
        if coupon:
            if subtotal >= coupon["min_order"]:
                applied_code = code
                if coupon["type"] == "percent":
                    raw = subtotal * (coupon["value"] / 100.0)
                    discount_amount = round(min(raw, coupon["max_discount"]), 2)
                    coupon_message = f"Saved Rs.{discount_amount:.0f} with {code}"
                elif coupon["type"] == "flat":
                    discount_amount = float(coupon["value"])
                    coupon_message = f"Saved Rs.{discount_amount:.0f} with {code}"
                elif coupon["type"] == "free_delivery":
                    discount_amount = effective_delivery
                    effective_delivery = 0.0
                    coupon_message = f"Free delivery unlocked with {code}"
            else:
                coupon_message = f"Minimum order Rs.{coupon['min_order']} required for {code}"

    taxable_amount = max(0.0, subtotal - (0.0 if applied_code == "FREEDEL" else discount_amount))
    tax_amount = round(taxable_amount * 0.05, 2)
    total_amount = round(taxable_amount + effective_delivery + tax_amount, 2)

    return {
        "subtotal": subtotal,
        "discount_amount": round(discount_amount, 2),
        "delivery_fee": round(effective_delivery, 2),
        "tax_amount": tax_amount,
        "total_amount": total_amount,
        "coupon_code": applied_code,
        "coupon_message": coupon_message,
    }


def get_dynamodb_table_schemas(table_names: Dict[str, str]) -> List[Dict[str, Any]]:
    """Return CreateTable definitions for AWS DynamoDB."""
    return [
        {
            "TableName": table_names["users"],
            "KeySchema": [{"AttributeName": "user_id", "KeyType": "HASH"}],
            "AttributeDefinitions": [
                {"AttributeName": "user_id", "AttributeType": "S"},
                {"AttributeName": "email", "AttributeType": "S"},
            ],
            "GlobalSecondaryIndexes": [
                {
                    "IndexName": "email-index",
                    "KeySchema": [{"AttributeName": "email", "KeyType": "HASH"}],
                    "Projection": {"ProjectionType": "ALL"},
                }
            ],
            "BillingMode": "PAY_PER_REQUEST",
        },
        {
            "TableName": table_names["restaurants"],
            "KeySchema": [{"AttributeName": "restaurant_id", "KeyType": "HASH"}],
            "AttributeDefinitions": [
                {"AttributeName": "restaurant_id", "AttributeType": "S"},
                {"AttributeName": "owner_id", "AttributeType": "S"},
            ],
            "GlobalSecondaryIndexes": [
                {
                    "IndexName": "owner_id-index",
                    "KeySchema": [{"AttributeName": "owner_id", "KeyType": "HASH"}],
                    "Projection": {"ProjectionType": "ALL"},
                }
            ],
            "BillingMode": "PAY_PER_REQUEST",
        },
        {
            "TableName": table_names["food_items"],
            "KeySchema": [{"AttributeName": "food_id", "KeyType": "HASH"}],
            "AttributeDefinitions": [
                {"AttributeName": "food_id", "AttributeType": "S"},
                {"AttributeName": "restaurant_id", "AttributeType": "S"},
            ],
            "GlobalSecondaryIndexes": [
                {
                    "IndexName": "restaurant_id-index",
                    "KeySchema": [{"AttributeName": "restaurant_id", "KeyType": "HASH"}],
                    "Projection": {"ProjectionType": "ALL"},
                }
            ],
            "BillingMode": "PAY_PER_REQUEST",
        },
        {
            "TableName": table_names["orders"],
            "KeySchema": [{"AttributeName": "order_id", "KeyType": "HASH"}],
            "AttributeDefinitions": [
                {"AttributeName": "order_id", "AttributeType": "S"},
                {"AttributeName": "customer_id", "AttributeType": "S"},
                {"AttributeName": "restaurant_id", "AttributeType": "S"},
            ],
            "GlobalSecondaryIndexes": [
                {
                    "IndexName": "customer_id-index",
                    "KeySchema": [{"AttributeName": "customer_id", "KeyType": "HASH"}],
                    "Projection": {"ProjectionType": "ALL"},
                },
                {
                    "IndexName": "restaurant_id-index",
                    "KeySchema": [{"AttributeName": "restaurant_id", "KeyType": "HASH"}],
                    "Projection": {"ProjectionType": "ALL"},
                },
            ],
            "BillingMode": "PAY_PER_REQUEST",
        },
        {
            "TableName": table_names["delivery_partners"],
            "KeySchema": [{"AttributeName": "partner_id", "KeyType": "HASH"}],
            "AttributeDefinitions": [
                {"AttributeName": "partner_id", "AttributeType": "S"},
                {"AttributeName": "user_id", "AttributeType": "S"},
            ],
            "GlobalSecondaryIndexes": [
                {
                    "IndexName": "user_id-index",
                    "KeySchema": [{"AttributeName": "user_id", "KeyType": "HASH"}],
                    "Projection": {"ProjectionType": "ALL"},
                }
            ],
            "BillingMode": "PAY_PER_REQUEST",
        },
        {
            "TableName": table_names["reviews"],
            "KeySchema": [{"AttributeName": "review_id", "KeyType": "HASH"}],
            "AttributeDefinitions": [
                {"AttributeName": "review_id", "AttributeType": "S"},
                {"AttributeName": "restaurant_id", "AttributeType": "S"},
            ],
            "GlobalSecondaryIndexes": [
                {
                    "IndexName": "restaurant_id-index",
                    "KeySchema": [{"AttributeName": "restaurant_id", "KeyType": "HASH"}],
                    "Projection": {"ProjectionType": "ALL"},
                }
            ],
            "BillingMode": "PAY_PER_REQUEST",
        },
        {
            "TableName": table_names["carts"],
            "KeySchema": [{"AttributeName": "user_id", "KeyType": "HASH"}],
            "AttributeDefinitions": [{"AttributeName": "user_id", "AttributeType": "S"}],
            "BillingMode": "PAY_PER_REQUEST",
        },
        {
            "TableName": table_names["notifications"],
            "KeySchema": [{"AttributeName": "notification_id", "KeyType": "HASH"}],
            "AttributeDefinitions": [
                {"AttributeName": "notification_id", "AttributeType": "S"},
                {"AttributeName": "user_id", "AttributeType": "S"},
            ],
            "GlobalSecondaryIndexes": [
                {
                    "IndexName": "user_id-index",
                    "KeySchema": [{"AttributeName": "user_id", "KeyType": "HASH"}],
                    "Projection": {"ProjectionType": "ALL"},
                }
            ],
            "BillingMode": "PAY_PER_REQUEST",
        },
    ]
