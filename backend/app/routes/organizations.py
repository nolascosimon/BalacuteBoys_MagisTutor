from flask import Blueprint, g, jsonify

from ..helpers import (
    MEMBER_ROLES,
    ORG_TYPES,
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
from ..models import Feedback, HelpRequest, Member, Organization, TutorSession, User, db
from ..permissions import can_help, cancel_offers_in_org, is_officer, member_role

bp = Blueprint("organizations", __name__)


def load_org(org_id):
    org = db.session.get(Organization, org_id)
    if org is None:
        raise not_found("Organization not found")
    return org


def need_officer_or_admin(org_id):
    if g.user.role != "admin" and not is_officer(g.user, org_id):
        raise forbidden("Only officers of this organization or an admin can do this")


def read_org_fields():
    f = Fields(get_body())
    name = f.text("name", 2, 150)
    org_type = f.choice("type", ORG_TYPES)
    description = f.text("description", 1, 500, required=False)
    f.done()
    return name, org_type, description


def check_member_role(user, role):
    if role in ("tutor", "officer") and not can_help(user):
        raise bad_request("Only a tutor or a verified instructor can be a tutor or officer", [
            {"field": "memberRole", "issue": "this user cannot take that role"}
        ])


def count_officers(org_id):
    return Member.query.filter_by(organization_id=org_id, member_role="officer").count()


@bp.get("/organizations")
@login_required
def list_organizations():
    query = Organization.query
    org_type = arg_choice("type", ORG_TYPES)
    if org_type:
        query = query.filter_by(type=org_type)
    return jsonify(paginate(query.order_by(Organization.id), lambda org: org.to_dict()))


@bp.post("/organizations")
@login_required
def create_organization():
    if g.user.role != "admin":
        raise forbidden("Only admins can create organizations")
    name, org_type, description = read_org_fields()
    if Organization.query.filter_by(name=name).first():
        raise conflict("An organization with this name already exists")
    org = Organization(name=name, type=org_type, description=description)
    db.session.add(org)
    db.session.commit()
    return jsonify(org.to_dict()), 201


@bp.get("/organizations/<int:org_id>")
@login_required
def get_organization(org_id):
    return jsonify(load_org(org_id).to_dict())


@bp.put("/organizations/<int:org_id>")
@login_required
def update_organization(org_id):
    org = load_org(org_id)
    need_officer_or_admin(org_id)
    name, org_type, description = read_org_fields()
    taken = Organization.query.filter(Organization.name == name, Organization.id != org_id).first()
    if taken:
        raise conflict("An organization with this name already exists")
    org.name = name
    org.type = org_type
    org.description = description
    db.session.commit()
    return jsonify(org.to_dict())


@bp.delete("/organizations/<int:org_id>")
@login_required
def delete_organization(org_id):
    if g.user.role != "admin":
        raise forbidden("Only admins can delete organizations")
    org = load_org(org_id)
    active = HelpRequest.query.filter(
        HelpRequest.organization_id == org_id,
        HelpRequest.status.in_(["open", "matched"]),
    ).count()
    if active:
        raise conflict("This organization still has open or matched requests")
    HelpRequest.query.filter_by(organization_id=org_id).update({"organization_id": None})
    Member.query.filter_by(organization_id=org_id).delete()
    db.session.delete(org)
    db.session.commit()
    return "", 204


@bp.get("/organizations/<int:org_id>/members")
@login_required
def list_members(org_id):
    load_org(org_id)
    if g.user.role != "admin" and member_role(g.user, org_id) is None:
        raise forbidden("Only members of this organization or an admin can see the members")
    query = Member.query.filter_by(organization_id=org_id).order_by(Member.id)
    return jsonify(paginate(query, lambda member: member.to_dict()))


@bp.post("/organizations/<int:org_id>/members")
@login_required
def add_member(org_id):
    load_org(org_id)
    need_officer_or_admin(org_id)
    f = Fields(get_body())
    user_id = f.integer("userId", 1)
    role = f.choice("memberRole", MEMBER_ROLES)
    f.done()

    user = db.session.get(User, user_id)
    if user is None or user.deleted:
        raise not_found("User not found")
    if member_role(user, org_id) is not None:
        raise conflict("This user is already a member")
    check_member_role(user, role)

    member = Member(organization_id=org_id, user_id=user_id, member_role=role)
    db.session.add(member)
    db.session.commit()
    return jsonify(member.to_dict()), 201


@bp.patch("/organizations/<int:org_id>/members/<int:user_id>")
@login_required
def change_member_role(org_id, user_id):
    load_org(org_id)
    need_officer_or_admin(org_id)
    member = Member.query.filter_by(organization_id=org_id, user_id=user_id).first()
    if member is None:
        raise not_found("This user is not a member of the organization")
    f = Fields(get_body())
    role = f.choice("memberRole", MEMBER_ROLES)
    f.done()

    check_member_role(member.user, role)
    if member.member_role == "officer" and role != "officer" and count_officers(org_id) == 1:
        raise conflict("The last officer cannot be changed to another role")

    member.member_role = role
    if role == "member":
        cancel_offers_in_org(user_id, org_id)
    db.session.commit()
    return jsonify(member.to_dict())


@bp.delete("/organizations/<int:org_id>/members/<int:user_id>")
@login_required
def remove_member(org_id, user_id):
    load_org(org_id)
    need_officer_or_admin(org_id)
    member = Member.query.filter_by(organization_id=org_id, user_id=user_id).first()
    if member is None:
        raise not_found("This user is not a member of the organization")
    if member.member_role == "officer" and count_officers(org_id) == 1:
        raise conflict("The last officer cannot be removed")
    cancel_offers_in_org(user_id, org_id)
    db.session.delete(member)
    db.session.commit()
    return "", 204


@bp.get("/organizations/<int:org_id>/summary")
@login_required
def organization_summary(org_id):
    load_org(org_id)
    need_officer_or_admin(org_id)

    open_requests = HelpRequest.query.filter_by(organization_id=org_id, status="open").count()
    sessions = (
        TutorSession.query.join(HelpRequest, TutorSession.request_id == HelpRequest.id)
        .filter(HelpRequest.organization_id == org_id)
        .all()
    )
    completed = [s for s in sessions if s.status == "completed"]
    hours = round(sum(s.duration_minutes for s in completed) / 60, 2)

    tutor_ids = {m.user_id for m in Member.query.filter(
        Member.organization_id == org_id, Member.member_role.in_(["tutor", "officer"])
    )}
    active = {s.tutor_id for s in sessions if s.status in ("accepted", "completed") and s.tutor_id in tutor_ids}

    ratings = []
    for session in completed:
        ratings += [row.rating for row in Feedback.query.filter_by(session_id=session.id)]
    average = round(sum(ratings) / len(ratings), 2) if ratings else None

    return jsonify({
        "organizationId": org_id,
        "openRequests": open_requests,
        "completedSessions": len(completed),
        "totalVolunteerHours": hours,
        "activeTutors": len(active),
        "averageRating": average,
    })
