import sys

from werkzeug.security import generate_password_hash

from app import create_app
from app.models import User, db

if len(sys.argv) != 4:
    print("Usage: python create_admin.py <name> <email> <password>")
    sys.exit(1)

name, email, password = sys.argv[1], sys.argv[2].lower(), sys.argv[3]

app = create_app()
with app.app_context():
    if User.query.filter_by(email=email).first():
        print("That email is already registered")
        sys.exit(1)
    admin = User(
        name=name,
        email=email,
        password_hash=generate_password_hash(password),
        role="admin",
        verification_status="verified",
    )
    db.session.add(admin)
    db.session.commit()
    print("Admin created")
