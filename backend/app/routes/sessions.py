from datetime import timedelta

from flask import Blueprint, g, jsonify
from sqlalchemy import func

from ..helpers import (
    MODES,
    SESSION_STATUSES,
    Fields,
    arg_choice,
    arg_int,
    bad_request,
    conflict,
    forbidden,
    get_body,
    login_required,
    not_found,
    paginate,
)
from ..models import HelpRequest, TutorSession, TutorSubject, db
from ..permissions import (
    can_help,
    can_see_session,
    cancel_session,
    is_verified_instructor,
    member_role,
    visible_sessions,
)
from ..timeutil import now

bp = Blueprint("sessions", __name__)


def load_session(session_id):
    session = db.session.get(TutorSession, session_id)
    if session is None:
        raise not_found("Session not found")
    return session


def check_can_offer(user, req):
    if user.role == "instructor" and user.verification_status != "verified":
        raise forbidden("Your instructor account is not verified yet")
    if not can_help(user):
        raise forbidden("Only tutors and verified instructors can offer sessions")
    if req.student_id == user.id:
        raise forbidden("You cannot offer a session on your own request")
    if req.panel == "peer" and user.role != "tutor":
        raise forbidden("Only tutors can answer peer requests")
    if req.panel == "instructor" and not is_verified_instructor(user):
        raise forbidden("Only verified instructors can answer instructor requests")
    if req.panel == "organization" and member_role(user, req.organization_id) not in ("tutor", "officer"):
        raise forbidden("Only tutors and officers of this organization can answer this request")
    has_subject = TutorSubject.query.filter(
        TutorSubject.tutor_id == user.id,
        func.lower(TutorSubject.subject) == req.subject.lower(),
    ).first()
    if not has_subject:
        raise forbidden("Add this subject to your tutor subjects first")


def overlaps(tutor_id, start, minutes, skip_id=None):
    end = start + timedelta(minutes=minutes)
    rows = TutorSession.query.filter(
        TutorSession.tutor_id == tutor_id,
        TutorSession.status.in_(["offered", "accepted"]),
    ).all()
    for row in rows:
        if row.id == skip_id:
            continue
        row_end = row.start_time + timedelta(minutes=row.duration_minutes)
        if row.start_time < end and start < row_end:
            return True
    return False


def check_schedule(start, minutes, mode, place, link):
    problems = []
    if mode == "in_person" and not place:
        problems.append({"field": "place", "issue": "place is required for in_person sessions"})
    if mode == "online" and not link:
        problems.append({"field": "meetingLink", "issue": "meetingLink is required for online sessions"})
    if start <= now():
        problems.append({"field": "startTime", "issue": "startTime must be in the future"})
    if problems:
        raise bad_request("Validation failed", problems)


@bp.get("/sessions")
@login_required
def list_sessions():
    query = visible_sessions(g.user)
    request_id = arg_int("requestId")
    if request_id is not None:
        query = query.filter(TutorSession.request_id == request_id)
    tutor_id = arg_int("tutorId")
    if tutor_id is not None:
        query = query.filter(TutorSession.tutor_id == tutor_id)
    status = arg_choice("status", SESSION_STATUSES)
    if status:
        query = query.filter(TutorSession.status == status)
    return jsonify(paginate(query.order_by(TutorSession.id.desc()), lambda row: row.to_dict()))


@bp.post("/sessions")
@login_required
def offer_session():
    f = Fields(get_body())
    request_id = f.integer("requestId", 1)
    start = f.moment("startTime")
    minutes = f.integer("durationMinutes", 15, 240)
    mode = f.choice("mode", MODES)
    place = f.text("place", 1, 150, required=False)
    link = f.link("meetingLink", required=False)
    f.done()

    req = db.session.get(HelpRequest, request_id)
    if req is None:
        raise not_found("Request not found")
    check_can_offer(g.user, req)
    check_schedule(start, minutes, mode, place, link)

    if req.status != "open":
        raise conflict("This request is no longer open")
    already = TutorSession.query.filter(
        TutorSession.request_id == req.id,
        TutorSession.tutor_id == g.user.id,
        TutorSession.status.in_(["offered", "accepted"]),
    ).first()
    if already:
        raise conflict("You already have an offer on this request")
    if overlaps(g.user.id, start, minutes):
        raise conflict("This time overlaps another session of yours")

    session = TutorSession(
        request_id=req.id,
        tutor_id=g.user.id,
        start_time=start,
        duration_minutes=minutes,
        mode=mode,
        place=place if mode == "in_person" else None,
        meeting_link=link if mode == "online" else None,
        status="offered",
    )
    db.session.add(session)
    db.session.commit()
    return jsonify(session.to_dict()), 201


@bp.get("/sessions/<int:session_id>")
@login_required
def get_session(session_id):
    session = load_session(session_id)
    if not can_see_session(g.user, session):
        raise forbidden("You cannot see this session")
    return jsonify(session.to_dict())


@bp.patch("/sessions/<int:session_id>")
@login_required
def update_session(session_id):
    session = load_session(session_id)
    if session.tutor_id != g.user.id:
        raise forbidden("Only the tutor of this session can change it")

    data = get_body()
    if not data:
        raise bad_request("Send at least one field to change")
    f = Fields(data)
    f.only(["startTime", "durationMinutes", "mode", "place", "meetingLink"])
    start = f.moment("startTime", required=False)
    minutes = f.integer("durationMinutes", 15, 240, required=False)
    mode = f.choice("mode", MODES, required=False)
    place = f.text("place", 1, 150, required=False)
    link = f.link("meetingLink", required=False)
    f.done()

    if session.status not in ("offered", "accepted"):
        raise conflict("Completed or cancelled sessions cannot be changed")

    start = start or session.start_time
    minutes = minutes or session.duration_minutes
    mode = mode or session.mode
    place = place or session.place
    link = link or session.meeting_link
    check_schedule(start, minutes, mode, place, link)
    if overlaps(session.tutor_id, start, minutes, skip_id=session.id):
        raise conflict("This time overlaps another session of yours")

    session.start_time = start
    session.duration_minutes = minutes
    session.mode = mode
    session.place = place if mode == "in_person" else None
    session.meeting_link = link if mode == "online" else None
    if session.status == "accepted":
        session.status = "offered"
        session.student_confirmed = False
        session.tutor_confirmed = False
    db.session.commit()
    return jsonify(session.to_dict())


@bp.delete("/sessions/<int:session_id>")
@login_required
def cancel(session_id):
    session = load_session(session_id)
    if g.user.id not in (session.tutor_id, session.request.student_id):
        raise forbidden("Only the tutor or the student of this session can cancel it")
    if session.status in ("completed", "cancelled"):
        raise conflict("This session is already " + session.status)
    cancel_session(session)
    db.session.commit()
    return "", 204


@bp.patch("/sessions/<int:session_id>/accept")
@login_required
def accept(session_id):
    session = load_session(session_id)
    req = session.request
    if req.student_id != g.user.id:
        raise forbidden("Only the student who posted the request can accept an offer")
    if session.status != "offered":
        raise conflict("Only offered sessions can be accepted")
    if session.start_time <= now():
        raise conflict("This session has already started")
    if req.status == "completed":
        raise conflict("This request is already completed")

    others = TutorSession.query.filter(
        TutorSession.request_id == req.id,
        TutorSession.id != session.id,
        TutorSession.status == "offered",
    ).all()
    for other in others:
        other.status = "cancelled"
    session.status = "accepted"
    req.status = "matched"
    db.session.commit()
    return jsonify(session.to_dict())


@bp.patch("/sessions/<int:session_id>/confirm")
@login_required
def confirm(session_id):
    session = load_session(session_id)
    is_tutor = g.user.id == session.tutor_id
    is_student = g.user.id == session.request.student_id
    if not is_tutor and not is_student:
        raise forbidden("Only the tutor or the student of this session can confirm it")
    if session.status != "accepted":
        raise conflict("Only accepted sessions can be confirmed")
    if session.start_time > now():
        raise conflict("This session has not started yet")
    if (is_tutor and session.tutor_confirmed) or (is_student and session.student_confirmed):
        raise conflict("You already confirmed this session")

    if is_tutor:
        session.tutor_confirmed = True
    else:
        session.student_confirmed = True
    if session.tutor_confirmed and session.student_confirmed:
        session.status = "completed"
        session.request.status = "completed"
    db.session.commit()
    return jsonify(session.to_dict())
