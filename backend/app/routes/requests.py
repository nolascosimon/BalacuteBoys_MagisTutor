from flask import Blueprint, g, jsonify, request

from ..helpers import (
    MODES,
    PANELS,
    REQUEST_STATUSES,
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
from ..models import HelpRequest, Organization, db
from ..permissions import can_see_request, member_role, remove_request, visible_requests

bp = Blueprint("requests", __name__)


def load_request(request_id):
    req = db.session.get(HelpRequest, request_id)
    if req is None:
        raise not_found("Request not found")
    return req


def read_request_fields():
    f = Fields(get_body())
    values = {
        "subject": f.text("subject", 2, 100),
        "topic": f.text("topic", 2, 200),
        "preferred_schedule": f.text("preferredSchedule", 1, 200),
        "mode": f.choice("mode", MODES),
    }
    panel = f.choice("panel", PANELS)
    org_id = f.integer("organizationId", 1, required=False)
    f.done()
    if panel == "organization" and org_id is None:
        raise bad_request("Validation failed", [
            {"field": "organizationId", "issue": "organizationId is required for organization requests"}
        ])
    if panel != "organization" and org_id is not None:
        raise bad_request("Validation failed", [
            {"field": "organizationId", "issue": "organizationId is only for organization requests"}
        ])
    return values, panel, org_id


@bp.get("/requests")
@login_required
def list_requests():
    query = visible_requests(g.user)
    subject = request.args.get("subject")
    if subject:
        query = query.filter(HelpRequest.subject.ilike(f"%{subject}%"))
    year_level = arg_int("yearLevel", None, 1, 5)
    if year_level is not None:
        query = query.filter(HelpRequest.student_year_level == year_level)
    status = arg_choice("status", REQUEST_STATUSES)
    if status:
        query = query.filter(HelpRequest.status == status)
    panel = arg_choice("panel", PANELS)
    if panel:
        query = query.filter(HelpRequest.panel == panel)
    org_id = arg_int("organizationId")
    if org_id is not None:
        query = query.filter(HelpRequest.organization_id == org_id)
    student_id = arg_int("studentId")
    if student_id is not None and g.user.role != "student":
        query = query.filter(HelpRequest.student_id == student_id)
    return jsonify(paginate(query.order_by(HelpRequest.id.desc()), lambda req: req.to_dict()))


@bp.post("/requests")
@login_required
def create_request():
    if g.user.role != "student":
        raise forbidden("Only students can post requests")
    values, panel, org_id = read_request_fields()
    if org_id is not None:
        if db.session.get(Organization, org_id) is None:
            raise not_found("Organization not found")
        if member_role(g.user, org_id) is None:
            raise forbidden("You must be a member of this organization")
    req = HelpRequest(
        student_id=g.user.id,
        student_year_level=g.user.year_level,
        panel=panel,
        organization_id=org_id,
        status="open",
        **values,
    )
    db.session.add(req)
    db.session.commit()
    return jsonify(req.to_dict()), 201


@bp.get("/requests/<int:request_id>")
@login_required
def get_request(request_id):
    req = load_request(request_id)
    if not can_see_request(g.user, req):
        raise forbidden("You cannot see this request")
    return jsonify(req.to_dict())


@bp.put("/requests/<int:request_id>")
@login_required
def update_request(request_id):
    req = load_request(request_id)
    if req.student_id != g.user.id:
        raise forbidden("Only the student who posted the request can edit it")
    values, panel, org_id = read_request_fields()
    if panel != req.panel or org_id != req.organization_id:
        raise bad_request("panel and organizationId cannot be changed")
    if req.status != "open":
        raise conflict("Only open requests can be edited")
    for key, value in values.items():
        setattr(req, key, value)
    db.session.commit()
    return jsonify(req.to_dict())


@bp.delete("/requests/<int:request_id>")
@login_required
def delete_request(request_id):
    req = load_request(request_id)
    if req.student_id != g.user.id and g.user.role != "admin":
        raise forbidden("Only the student who posted the request or an admin can delete it")
    if req.status == "matched":
        raise conflict("Cancel the accepted session first")
    if req.status == "completed":
        raise conflict("Completed requests are kept for the session history")
    remove_request(req)
    db.session.commit()
    return "", 204
