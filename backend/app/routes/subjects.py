from flask import Blueprint, g, jsonify, request
from sqlalchemy import func

from ..helpers import Fields, arg_int, conflict, forbidden, get_body, login_required, not_found, paginate
from ..models import TutorSubject, User, db
from ..permissions import can_help

bp = Blueprint("subjects", __name__)


@bp.get("/tutor-subjects")
@login_required
def list_subjects():
    query = TutorSubject.query.join(User, TutorSubject.tutor_id == User.id).filter(
        User.deleted.is_(False),
        User.verification_status == "verified",
    )
    tutor_id = arg_int("tutorId")
    if tutor_id is not None:
        query = query.filter(TutorSubject.tutor_id == tutor_id)
    subject = request.args.get("subject")
    if subject:
        query = query.filter(TutorSubject.subject.ilike(f"%{subject}%"))
    return jsonify(paginate(query.order_by(TutorSubject.id), lambda row: row.to_dict()))


@bp.post("/tutor-subjects")
@login_required
def add_subject():
    if not can_help(g.user):
        raise forbidden("Only tutors and verified instructors can add subjects")
    f = Fields(get_body())
    subject = f.text("subject", 2, 100)
    f.done()

    exists = TutorSubject.query.filter(
        TutorSubject.tutor_id == g.user.id,
        func.lower(TutorSubject.subject) == subject.lower(),
    ).first()
    if exists:
        raise conflict("You already have this subject")

    row = TutorSubject(tutor_id=g.user.id, subject=subject)
    db.session.add(row)
    db.session.commit()
    return jsonify(row.to_dict()), 201


@bp.delete("/tutor-subjects/<int:subject_id>")
@login_required
def remove_subject(subject_id):
    row = db.session.get(TutorSubject, subject_id)
    if row is None:
        raise not_found("Subject not found")
    if row.tutor_id != g.user.id and g.user.role != "admin":
        raise forbidden("You can only remove your own subjects")
    db.session.delete(row)
    db.session.commit()
    return "", 204
