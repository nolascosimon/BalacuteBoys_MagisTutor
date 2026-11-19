from flask import Blueprint, g, jsonify

from ..helpers import (
    Fields,
    arg_int,
    bad_request,
    conflict,
    forbidden,
    get_body,
    login_required,
    not_found,
    paginate,
)
from ..models import Feedback, TutorSession, db
from ..permissions import can_see_session

bp = Blueprint("feedback", __name__)


def load_feedback(feedback_id):
    row = db.session.get(Feedback, feedback_id)
    if row is None:
        raise not_found("Feedback not found")
    return row


@bp.get("/feedback")
@login_required
def list_feedback():
    session_id = arg_int("sessionId")
    tutor_id = arg_int("tutorId")
    if session_id is None and tutor_id is None and g.user.role != "admin":
        raise bad_request("Use sessionId or tutorId")

    query = Feedback.query.join(TutorSession, Feedback.session_id == TutorSession.id)
    if session_id is not None:
        session = db.session.get(TutorSession, session_id)
        if session is None:
            raise not_found("Session not found")
        if not can_see_session(g.user, session):
            raise forbidden("You cannot see the feedback of this session")
        query = query.filter(Feedback.session_id == session_id)
    if tutor_id is not None:
        query = query.filter(TutorSession.tutor_id == tutor_id)
    return jsonify(paginate(query.order_by(Feedback.id), lambda row: row.to_dict()))


@bp.post("/feedback")
@login_required
def create_feedback():
    f = Fields(get_body())
    session_id = f.integer("sessionId", 1)
    rating = f.integer("rating", 1, 5)
    comment = f.text("comment", 1, 500, required=False)
    f.done()

    session = db.session.get(TutorSession, session_id)
    if session is None:
        raise not_found("Session not found")
    if session.request.student_id != g.user.id:
        raise forbidden("Only the student of this session can leave feedback")
    if session.status != "completed":
        raise conflict("You can only rate a completed session")
    if Feedback.query.filter_by(session_id=session_id, rater_id=g.user.id).first():
        raise conflict("You already left feedback for this session")

    row = Feedback(session_id=session_id, rater_id=g.user.id, rating=rating, comment=comment)
    db.session.add(row)
    db.session.commit()
    return jsonify(row.to_dict()), 201


@bp.get("/feedback/<int:feedback_id>")
@login_required
def get_feedback(feedback_id):
    return jsonify(load_feedback(feedback_id).to_dict())


@bp.patch("/feedback/<int:feedback_id>")
@login_required
def update_feedback(feedback_id):
    row = load_feedback(feedback_id)
    if row.rater_id != g.user.id:
        raise forbidden("Only the person who wrote this feedback can change it")
    data = get_body()
    if not data:
        raise bad_request("Send at least one field to change")
    f = Fields(data)
    f.only(["rating", "comment"])
    rating = f.integer("rating", 1, 5, required=False)
    comment = f.text("comment", 1, 500, required=False)
    f.done()
    if rating is not None:
        row.rating = rating
    if comment is not None:
        row.comment = comment
    db.session.commit()
    return jsonify(row.to_dict())


@bp.delete("/feedback/<int:feedback_id>")
@login_required
def delete_feedback(feedback_id):
    row = load_feedback(feedback_id)
    if row.rater_id != g.user.id and g.user.role != "admin":
        raise forbidden("Only the person who wrote this feedback or an admin can delete it")
    db.session.delete(row)
    db.session.commit()
    return "", 204
