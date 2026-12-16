import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


class Config:
    """Environment-driven application configuration."""

    SECRET_KEY = os.environ.get("SECRET_KEY", "cravecloud-dev-secret-key-change-me")
    JWT_SECRET_KEY = os.environ.get(
        "JWT_SECRET_KEY", "cravecloud-dev-jwt-secret-key-change-me-32bytes"
    )
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=int(os.environ.get("JWT_EXPIRES_HOURS", "24")))

    # Storage mode: 'local' (JSON or PostgreSQL via DATABASE_URL), 'aws' (AWS DynamoDB)
    STORAGE_BACKEND = os.environ.get("STORAGE_BACKEND", "local").lower()
    DATABASE_URL = os.environ.get("DATABASE_URL") or None

    # AWS Settings (uses IAM Role automatically on EC2 if keys are empty)
    AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")
    AWS_ACCESS_KEY_ID = os.environ.get("AWS_ACCESS_KEY_ID") or None
    AWS_SECRET_ACCESS_KEY = os.environ.get("AWS_SECRET_ACCESS_KEY") or None
    DYNAMODB_ENDPOINT_URL = os.environ.get("DYNAMODB_ENDPOINT_URL") or None
    DYNAMODB_TABLE_PREFIX = os.environ.get("DYNAMODB_TABLE_PREFIX", "CraveCloud_")
    SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN") or None

    # Local storage & uploads
    LOCAL_DB_PATH = os.environ.get(
        "LOCAL_DB_PATH", os.path.join(BASE_DIR, "data", "local_db.json")
    )
    UPLOAD_FOLDER = os.environ.get(
        "UPLOAD_FOLDER", os.path.join(BASE_DIR, "static", "uploads")
    )
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024  # 5 MB image uploads
    ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}

    # CORS
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.environ.get(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ]

    # Table names
    TABLES = {
        "users": f"{DYNAMODB_TABLE_PREFIX}Users",
        "restaurants": f"{DYNAMODB_TABLE_PREFIX}Restaurants",
        "food_items": f"{DYNAMODB_TABLE_PREFIX}FoodItems",
        "orders": f"{DYNAMODB_TABLE_PREFIX}Orders",
        "delivery_partners": f"{DYNAMODB_TABLE_PREFIX}DeliveryPartners",
        "reviews": f"{DYNAMODB_TABLE_PREFIX}Reviews",
        "carts": f"{DYNAMODB_TABLE_PREFIX}Carts",
        "notifications": f"{DYNAMODB_TABLE_PREFIX}Notifications",
    }
