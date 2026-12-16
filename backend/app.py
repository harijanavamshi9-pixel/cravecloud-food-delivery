import os
import sys

# Ensure backend directory is on sys.path whether run from project root or backend/
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager

from config.settings import Config
from routes import ALL_BLUEPRINTS
from services.dynamodb_service import db
from services.seed_data import seed_initial_data


def create_app(test_config=None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    CORS(
        app,
        resources={r"/api/*": {"origins": "*"}, r"/uploads/*": {"origins": "*"}},
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        supports_credentials=True,
    )

    jwt = JWTManager(app)

    @jwt.unauthorized_loader
    def handle_missing_token(reason):
        return jsonify({"error": "Authentication token required", "detail": reason}), 401

    @jwt.invalid_token_loader
    def handle_invalid_token(reason):
        return jsonify({"error": "Invalid authentication token", "detail": reason}), 401

    @jwt.expired_token_loader
    def handle_expired_token(_jwt_header, _jwt_payload):
        return jsonify({"error": "Session expired. Please log in again."}), 401

    for bp in ALL_BLUEPRINTS:
        app.register_blueprint(bp)

    @app.route("/uploads/<path:filename>", methods=["GET"])
    def serve_uploaded_file(filename):
        return send_from_directory(app.config["UPLOAD_FOLDER"], filename)

    @app.route("/", methods=["GET", "HEAD"])
    def index():
        return (
            jsonify(
                {
                    "status": "ok",
                    "service": "CraveCloud Food Delivery API",
                    "health": "/api/health",
                }
            ),
            200,
        )

    @app.route("/api/health", methods=["GET"])
    def health():
        return (
            jsonify(
                {
                    "status": "ok",
                    "service": "CraveCloud Food Delivery API",
                    "storage_backend": Config.STORAGE_BACKEND,
                    "storage_driver": getattr(db, "driver_name", Config.STORAGE_BACKEND),
                    "aws_region": Config.AWS_REGION,
                    "sns_configured": bool(Config.SNS_TOPIC_ARN),
                }
            ),
            200,
        )

    @app.errorhandler(404)
    def not_found(_e):
        return jsonify({"error": "Endpoint not found"}), 404

    @app.errorhandler(413)
    def file_too_large(_e):
        return jsonify({"error": "Uploaded file exceeds 5 MB limit"}), 413

    with app.app_context():
        db.init_tables()
        seed_initial_data()

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_DEBUG", "true").lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)
