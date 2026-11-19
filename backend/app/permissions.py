from sqlalchemy import or_

from .helpers import forbidden
from .models import HelpRequest, Member, TutorSession, db


def is_verified_instructor(user):
    return user.role == "instructor" and user.verification_status == "verified"


def can_help(user):
    return user.role == "tutor" or is_verified_instructor(user)


def member_role(user, org_id):
    if org_id is None:
        return None
    member = Member.query.filter_by(user_id=user.id, organization_id=org_id).first()
    return member.member_role if member else None


def is_officer(user, org_id):
    return member_role(user, org_id) == "officer"


def org_ids(user, roles):
    rows = Member.query.filter(Member.user_id == user.id, Member.member_role.in_(roles)).all()
    return [row.organization_id for row in rows]


def can_see_request(user, req):
    if user.role == "admin" or req.student_id == user.id:
        return True
    if is_officer(user, req.organization_id):
        return True
    if user.role == "tutor" and req.panel == "peer":
        return True
    if is_verified_instructor(user) and req.panel == "instructor":
        return True
    if can_help(user) and req.panel == "organization":
        return member_role(user, req.organization_id) in ("tutor", "officer")
    return False


def visible_requests(user):
    query = HelpRequest.query
    if user.role == "admin":
        return query
    conditions = [HelpRequest.student_id == user.id]
    officer_orgs = org_ids(user, ["officer"])
    if officer_orgs:
        conditions.append(HelpRequest.organization_id.in_(officer_orgs))
    if user.role in ("tutor", "instructor"):
        if user.role == "instructor" and user.verification_status != "verified":
            raise forbidden("Your instructor account is not verified yet")
        conditions.append(HelpRequest.panel == ("peer" if user.role == "tutor" else "instructor"))
        working_orgs = org_ids(user, ["tutor", "officer"])
        if working_orgs:
            conditions.append(HelpRequest.organization_id.in_(working_orgs))
    return query.filter(or_(*conditions))


def can_see_session(user, session):
    req = session.request
    return (
        user.role == "admin"
        or session.tutor_id == user.id
        or req.student_id == user.id
        or is_officer(user, req.organization_id)
    )


def visible_sessions(user):
    query = TutorSession.query
    if user.role == "admin":
        return query
    query = query.join(HelpRequest, TutorSession.request_id == HelpRequest.id)
    conditions = [TutorSession.tutor_id == user.id, HelpRequest.student_id == user.id]
    officer_orgs = org_ids(user, ["officer"])
    if officer_orgs:
        conditions.append(HelpRequest.organization_id.in_(officer_orgs))
    return query.filter(or_(*conditions))


def cancel_session(session):
    if session.status not in ("offered", "accepted"):
        return
    was_matched = session.status == "accepted" or session.request.status == "matched"
    session.status = "cancelled"
    if was_matched and session.request.status == "matched":
        session.request.status = "open"


def cancel_offers_in_org(user_id, org_id):
    rows = (
        TutorSession.query.join(HelpRequest, TutorSession.request_id == HelpRequest.id)
        .filter(
            TutorSession.tutor_id == user_id,
            TutorSession.status == "offered",
            HelpRequest.organization_id == org_id,
        )
        .all()
    )
    for row in rows:
        cancel_session(row)


def remove_request(req):
    for session in TutorSession.query.filter_by(request_id=req.id).all():
        db.session.delete(session)
    db.session.delete(req)
