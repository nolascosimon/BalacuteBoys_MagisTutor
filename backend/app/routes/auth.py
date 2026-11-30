from flask import Blueprint, jsonify
from werkzeug.security import check_password_hash, generate_password_hash

from ..helpers import Fields, bad_request, conflict, get_body, make_token, unauthorized
from ..models import User, db

bp = Blueprint("auth", __name__)


@bp.post("/auth/register")
def register():
    f = Fields(get_body())
    name = f.text("name", 2, 100)
    email = f.email("email")
    password = f.text("password", 8, 72)
    role = f.choice("role", ["student", "tutor", "instructor"], required=False) or "student"
    course = f.text("course", 1, 100, required=False)
    year_level = f.integer("yearLevel", 1, 5, required=False)
    specialties = f.text("specialties", 1, 300, required=False)
    f.done()

    if role in ("tutor", "instructor") and not specialties:
        raise bad_request("Validation failed", [
            {"field": "specialties", "issue": "tutors and instructors must list their specialties and skills"}
        ])

    email = email.lower()
    if User.query.filter_by(email=email).first():
        raise conflict("This email is already registered")

    user = User(
        name=name,
        email=email,
        password_hash=generate_password_hash(password),
        role=role,
        verification_status="verified" if role == "student" else "pending",
        course=course,
        year_level=year_level,
        specialties=specialties if role in ("tutor", "instructor") else None,
    )
    db.session.add(user)
    db.session.commit()
    return jsonify(user.to_dict()), 201


@bp.post("/auth/login")
def login():
    f = Fields(get_body())
    email = f.text("email")
    password = f.text("password")
    f.done()

    user = User.query.filter_by(email=email.lower()).first()
    if user is None or user.deleted or not check_password_hash(user.password_hash, password):
        raise unauthorized("Wrong email or password")
    return jsonify({"accessToken": make_token(user), "tokenType": "Bearer", "expiresIn": 3600})
