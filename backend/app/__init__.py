import os

from flask import Flask, jsonify
from flask_cors import CORS
from sqlalchemy import inspect, text
from werkzeug.exceptions import HTTPException

from .helpers import ApiError
from .models import db
from .routes import auth, feedback, hours, organizations, requests, sessions, subjects, users

CODES = {400: "bad_request", 401: "unauthorized", 403: "forbidden", 404: "not_found", 405: "bad_request"}


def create_app(config=None):
    app = Flask(__name__)
    app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "change-this-secret")
    app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("DATABASE_URL", "sqlite:///magistutor.db")
    if config:
        app.config.update(config)
    app.json.sort_keys = False

    CORS(app)
    db.init_app(app)

    for module in (auth, users, organizations, subjects, requests, sessions, feedback, hours):
        app.register_blueprint(module.bp, url_prefix="/api/v1")

    @app.errorhandler(ApiError)
    def api_error(error):
        body = {"error": error.error, "message": error.message}
        if error.details:
            body["details"] = error.details
        return jsonify(body), error.status

    @app.errorhandler(HTTPException)
    def http_error(error):
        code = CODES.get(error.code, "bad_request")
        return jsonify({"error": code, "message": error.description}), error.code

    @app.errorhandler(Exception)
    def server_error(error):
        db.session.rollback()
        return jsonify({"error": "server_error", "message": "Something went wrong on the server"}), 500

    with app.app_context():
        db.create_all()
        columns = [column["name"] for column in inspect(db.engine).get_columns("users")]
        if "specialties" not in columns:
            db.session.execute(text("ALTER TABLE users ADD COLUMN specialties VARCHAR(300)"))
            db.session.commit()

    return app
