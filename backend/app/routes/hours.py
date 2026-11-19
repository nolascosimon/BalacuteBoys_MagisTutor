from datetime import date

from flask import Blueprint, g, jsonify, request

from ..helpers import bad_request, forbidden, login_required, not_found
from ..models import Feedback, HelpRequest, TutorSession, User, db
from ..permissions import is_officer, member_role
from ..timeutil import local_date

bp = Blueprint("hours", __name__)


def read_date(name):
    raw = request.args.get(name)
    if not raw:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise bad_request(f"{name} must be a date like 2026-11-06")


@bp.get("/tutors/<int:tutor_id>/hours")
@login_required
def tutor_hours(tutor_id):
    tutor = db.session.get(User, tutor_id)
    if tutor is None or tutor.deleted or tutor.role not in ("tutor", "instructor"):
        raise not_found("Tutor not found")

    start = read_date("from")
    end = read_date("to")
    if start and end and start > end:
        raise bad_request("from must not be after to")
    raw_org = request.args.get("organizationId")
    try:
        org_id = int(raw_org) if raw_org else None
    except ValueError:
        raise bad_request("organizationId must be a whole number")

    allowed = g.user.id == tutor_id or g.user.role == "admin"
    if not allowed and org_id is not None:
        allowed = is_officer(g.user, org_id) and member_role(tutor, org_id) is not None
    if not allowed:
        raise forbidden("You cannot see these hours")

    query = TutorSession.query.join(HelpRequest, TutorSession.request_id == HelpRequest.id).filter(
        TutorSession.tutor_id == tutor_id,
        TutorSession.status == "completed",
    )
    if org_id is not None:
        query = query.filter(HelpRequest.organization_id == org_id)

    entries = []
    ratings = []
    total_minutes = 0
    for session in query.order_by(TutorSession.start_time).all():
        day = local_date(session.start_time)
        if (start and day < start) or (end and day > end):
            continue
        total_minutes += session.duration_minutes
        entries.append({
            "sessionId": session.id,
            "date": day.isoformat(),
            "subject": session.request.subject,
            "hours": round(session.duration_minutes / 60, 2),
        })
        ratings += [row.rating for row in Feedback.query.filter_by(session_id=session.id)]

    return jsonify({
        "tutorId": tutor_id,
        "totalHours": round(total_minutes / 60, 2),
        "sessionsCompleted": len(entries),
        "averageRating": round(sum(ratings) / len(ratings), 2) if ratings else None,
        "entries": entries,
    })
