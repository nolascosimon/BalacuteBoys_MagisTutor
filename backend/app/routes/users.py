from flask import Blueprint, g, jsonify, request
from sqlalchemy import or_

from ..helpers import (
    ROLES,
    VERIFICATION,
    Fields,
    arg_choice,
    bad_request,
    conflict,
    forbidden,
    get_body,
    login_required,
    not_found,
    paginate,
)
from ..models import HelpRequest, Member, TutorSession, TutorSubject, User, db
from ..permissions import cancel_session, remove_request

bp = Blueprint("users", __name__)


def load_user(user_id):
    user = db.session.get(User, user_id)
    if user is None or user.deleted:
        raise not_found("User not found")
    return user


def active_sessions_as_tutor(user):
    return TutorSession.query.filter(
        TutorSession.tutor_id == user.id,
        TutorSession.status.in_(["offered", "accepted"]),
    ).all()


@bp.get("/users")
@login_required
def list_users():
    if g.user.role != "admin":
        raise forbidden("Only admins can list users")
    query = User.query.filter_by(deleted=False)
    role = arg_choice("role", ROLES)
    if role:
        query = query.filter_by(role=role)
    status = arg_choice("verificationStatus", VERIFICATION)
    if status:
        query = query.filter_by(verification_status=status)
    search = request.args.get("search")
    if search:
        like = f"%{search}%"
        query = query.filter(or_(User.name.ilike(like), User.email.ilike(like)))
    return jsonify(paginate(query.order_by(User.id), lambda user: user.to_dict()))


@bp.get("/users/<int:user_id>")
@login_required
def get_user(user_id):
    if g.user.id != user_id and g.user.role != "admin":
        raise forbidden("You can only view your own account")
    return jsonify(load_user(user_id).to_dict())


@bp.patch("/users/<int:user_id>")
@login_required
def update_user(user_id):
    actor = g.user
    if actor.id != user_id and actor.role != "admin":
        raise forbidden("You can only update your own account")
    user = load_user(user_id)

    data = get_body()
    if not data:
        raise bad_request("Send at least one field to change")
    f = Fields(data)
    f.only(["name", "course", "yearLevel", "specialties", "role", "verificationStatus"])
    name = f.text("name", 2, 100, required=False)
    course = f.text("course", 1, 100, required=False)
    year_level = f.integer("yearLevel", 1, 5, required=False)
    specialties = f.text("specialties", 1, 300, required=False)
    role = f.choice("role", ROLES, required=False)
    status = f.choice("verificationStatus", VERIFICATION, required=False)
    f.done()

    if status is not None:
        if actor.role != "admin":
            raise forbidden("Only an admin can change the verification status")
        if (role or user.role) == "admin":
            raise bad_request("Admin accounts are always verified")

    role_changes = role is not None and role != user.role
    if role_changes:
        if actor.role != "admin" and (user.role not in ("student", "tutor") or role not in ("student", "tutor")):
            raise forbidden("Only an admin can set this role")
        if user.role in ("tutor", "instructor") and active_sessions_as_tutor(user):
            raise conflict("This user still has offered or accepted sessions as a tutor")
        if user.role == "student":
            open_requests = HelpRequest.query.filter(
                HelpRequest.student_id == user.id,
                HelpRequest.status.in_(["open", "matched"]),
            ).count()
            if open_requests:
                raise conflict("This user still has open or matched requests")

    if role_changes and role in ("tutor", "instructor") and not (specialties or user.specialties):
        raise bad_request("Validation failed", [
            {"field": "specialties", "issue": "tutors and instructors must list their specialties and skills"}
        ])

    if name is not None:
        user.name = name
    if course is not None:
        user.course = course
    if year_level is not None:
        user.year_level = year_level
    if specialties is not None:
        user.specialties = specialties
    if role_changes:
        user.role = role
        if actor.role != "admin":
            user.verification_status = "verified" if role == "student" else "pending"
    if status is not None:
        user.verification_status = status
        if status == "rejected":
            for session in active_sessions_as_tutor(user):
                if session.status == "offered":
                    cancel_session(session)

    db.session.commit()
    return jsonify(user.to_dict())


@bp.delete("/users/<int:user_id>")
@login_required
def delete_user(user_id):
    if g.user.role != "admin":
        raise forbidden("Only admins can delete accounts")
    user = load_user(user_id)
    if user.id == g.user.id:
        raise conflict("You cannot delete your own account")

    for member in Member.query.filter_by(user_id=user.id, member_role="officer").all():
        other_officers = Member.query.filter(
            Member.organization_id == member.organization_id,
            Member.member_role == "officer",
            Member.user_id != user.id,
        ).count()
        if other_officers == 0:
            raise conflict("This user is the last officer of an organization")

    for req in HelpRequest.query.filter(HelpRequest.student_id == user.id, HelpRequest.status != "completed").all():
        remove_request(req)
    for session in active_sessions_as_tutor(user):
        cancel_session(session)

    TutorSubject.query.filter_by(tutor_id=user.id).delete()
    Member.query.filter_by(user_id=user.id).delete()
    user.name = "Deleted user"
    user.email = f"deleted-{user.id}@deleted.invalid"
    user.password_hash = ""
    user.deleted = True
    db.session.commit()
    return "", 204
