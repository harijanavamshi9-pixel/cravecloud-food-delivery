from functools import wraps
from flask import jsonify
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request
from werkzeug.security import check_password_hash, generate_password_hash


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="pbkdf2:sha256", salt_length=16)


def verify_password(password: str, password_hash: str) -> bool:
    return check_password_hash(password_hash, password)


def role_required(*allowed_roles: str):
    """Decorator enforcing JWT authentication and role-based access control."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            claims = get_jwt()
            user_role = claims.get("role")
            if user_role not in allowed_roles:
                return (
                    jsonify(
                        {
                            "error": "Access forbidden for your account role",
                            "required_roles": list(allowed_roles),
                            "current_role": user_role,
                        }
                    ),
                    403,
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def current_user_context():
    claims = get_jwt()
    return {
        "user_id": get_jwt_identity(),
        "role": claims.get("role"),
        "email": claims.get("email"),
        "name": claims.get("name"),
    }
