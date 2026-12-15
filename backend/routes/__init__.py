from .auth_routes import auth_bp
from .cart_routes import cart_bp
from .delivery_routes import delivery_bp
from .food_routes import food_bp
from .notification_routes import notification_bp
from .order_routes import order_bp
from .restaurant_routes import restaurant_bp
from .review_routes import review_bp

ALL_BLUEPRINTS = [
    auth_bp,
    restaurant_bp,
    food_bp,
    cart_bp,
    order_bp,
    delivery_bp,
    review_bp,
    notification_bp,
]
