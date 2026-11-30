import re
from datetime import datetime, timedelta, timezone
from functools import wraps

import jwt
from flask import current_app, g, request

from .models import User, db
from .timeutil import to_db

ROLES = ["student", "tutor", "instructor", "admin"]
VERIFICATION = ["pending", "verified", "rejected"]
WAITING_MESSAGES = {
    "pending": "Your account is waiting for admin approval",
    "rejected": "Your account was not approved by an admin",
}
MODES = ["online", "in_person"]
PANELS = ["peer", "instructor", "organization"]
ORG_TYPES = ["student_org", "department", "instructor_group"]
MEMBER_ROLES = ["officer", "tutor", "member"]
REQUEST_STATUSES = ["open", "matched", "completed"]
SESSION_STATUSES = ["offered", "accepted", "completed", "cancelled"]

EMAIL_PATTERN = re.compile(r"^[A-Za-z0-9._%+-]+@(my\.)?xu\.edu\.ph$")


class ApiError(Exception):
    def __init__(self, status, error, message, details=None):
        super().__init__(message)
        self.status = status
        self.error = error
        self.message = message
        self.details = details


def bad_request(message, details=None):
    return ApiError(400, "bad_request", message, details)


def unauthorized(message="Login required"):
    return ApiError(401, "unauthorized", message)


def forbidden(message="You cannot modify this resource"):
    return ApiError(403, "forbidden", message)


def not_found(message="Resource not found"):
    return ApiError(404, "not_found", message)


def conflict(message):
    return ApiError(409, "conflict", message)


def get_body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise bad_request("Request body must be a JSON object")
    return data


class Fields:
    def __init__(self, data):
        self.data = data
        self.problems = []

    def problem(self, name, issue):
        self.problems.append({"field": name, "issue": issue})
        return None

    def present(self, name, required):
        if name not in self.data or self.data[name] is None:
            if required:
                self.problem(name, f"{name} is required")
            return False
        return True

    def only(self, allowed):
        for name in self.data:
            if name not in allowed:
                self.problem(name, f"{name} cannot be set here")

    def text(self, name, minimum=1, maximum=255, required=True):
        if not self.present(name, required):
            return None
        value = self.data[name]
        if not isinstance(value, str):
            return self.problem(name, f"{name} must be text")
        value = value.strip() if name != "password" else value
        if len(value) < minimum or len(value) > maximum:
            return self.problem(name, f"{name} must be {minimum} to {maximum} characters")
        return value

    def email(self, name, required=True):
        value = self.text(name, 1, 255, required)
        if value is not None and not EMAIL_PATTERN.match(value):
            return self.problem(name, "Use your XU email (@xu.edu.ph or @my.xu.edu.ph)")
        return value

    def integer(self, name, minimum=None, maximum=None, required=True):
        if not self.present(name, required):
            return None
        value = self.data[name]
        if isinstance(value, bool) or not isinstance(value, int):
            return self.problem(name, f"{name} must be a whole number")
        if minimum is not None and value < minimum:
            return self.problem(name, f"{name} must be at least {minimum}")
        if maximum is not None and value > maximum:
            return self.problem(name, f"{name} must be at most {maximum}")
        return value

    def choice(self, name, options, required=True):
        if not self.present(name, required):
            return None
        value = self.data[name]
        if value not in options:
            return self.problem(name, f"{name} must be one of: {', '.join(options)}")
        return value

    def moment(self, name, required=True):
        if not self.present(name, required):
            return None
        value = self.data[name]
        try:
            parsed = datetime.fromisoformat(value)
        except (TypeError, ValueError):
            return self.problem(name, f"{name} must be a date and time with an offset")
        if parsed.tzinfo is None:
            return self.problem(name, f"{name} must include an offset such as +08:00")
        return to_db(parsed)

    def link(self, name, required=True):
        value = self.text(name, 1, 500, required)
        if value is not None and not re.match(r"^https?://\S+$", value):
            return self.problem(name, f"{name} must be a web link")
        return value

    def done(self):
        if self.problems:
            raise bad_request("Validation failed", self.problems)


def arg_int(name, default=None, minimum=None, maximum=None):
    raw = request.args.get(name)
    if raw is None or raw == "":
        return default
    try:
        value = int(raw)
    except ValueError:
        raise bad_request(f"{name} must be a whole number")
    if minimum is not None and value < minimum:
        raise bad_request(f"{name} must be at least {minimum}")
    if maximum is not None and value > maximum:
        raise bad_request(f"{name} must be at most {maximum}")
    return value


def arg_choice(name, options):
    value = request.args.get(name)
    if value is None or value == "":
        return None
    if value not in options:
        raise bad_request(f"{name} must be one of: {', '.join(options)}")
    return value


def paginate(query, serialize):
    page = arg_int("page", 1, 1)
    limit = arg_int("limit", 20, 1, 100)
    total = query.count()
    rows = query.offset((page - 1) * limit).limit(limit).all()
    return {"data": [serialize(row) for row in rows], "page": page, "limit": limit, "total": total}


def make_token(user):
    payload = {
        "sub": str(user.id),
        "exp": datetime.now(timezone.utc) + timedelta(seconds=3600),
    }
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")


def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        parts = request.headers.get("Authorization", "").split()
        if len(parts) != 2 or parts[0].lower() != "bearer":
            raise unauthorized()
        try:
            payload = jwt.decode(parts[1], current_app.config["SECRET_KEY"], algorithms=["HS256"])
        except jwt.PyJWTError:
            raise unauthorized("Invalid or expired token")
        user = db.session.get(User, int(payload["sub"]))
        if user is None or user.deleted:
            raise unauthorized("Account not found")
        if user.verification_status != "verified":
            own_account = request.endpoint in ("users.get_user", "users.update_user") and kwargs.get("user_id") == user.id
            if not own_account:
                raise forbidden(WAITING_MESSAGES[user.verification_status])
        g.user = user
        return view(*args, **kwargs)

    return wrapper
