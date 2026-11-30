from datetime import timedelta

import pytest
from werkzeug.security import generate_password_hash

from app import create_app
from app.models import TutorSession, User, db
from app.timeutil import now, show

PASSWORD = "password123"


@pytest.fixture
def app(tmp_path):
    app = create_app({"SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path}/test.db", "TESTING": True})
    with app.app_context():
        admin = User(
            name="Admin",
            email="admin@xu.edu.ph",
            password_hash=generate_password_hash(PASSWORD),
            role="admin",
            verification_status="verified",
        )
        db.session.add(admin)
        db.session.commit()
    return app


@pytest.fixture
def client(app):
    return app.test_client()


def signup(client, name, email, role="student", year=3, approve=True):
    body = {"name": name, "email": email, "password": PASSWORD, "role": role, "yearLevel": year}
    if role in ("tutor", "instructor"):
        body["specialties"] = "Algorithms, discrete math"
    reply = client.post("/api/v1/auth/register", json=body)
    assert reply.status_code == 201
    user_id = reply.get_json()["id"]
    if approve and role != "student":
        admin = login(client, "admin@xu.edu.ph")
        done = client.patch(f"/api/v1/users/{user_id}", json={"verificationStatus": "verified"}, headers=admin)
        assert done.status_code == 200
    return user_id


def login(client, email):
    reply = client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert reply.status_code == 200
    return {"Authorization": "Bearer " + reply.get_json()["accessToken"]}


def later(hours):
    return show(now() + timedelta(hours=hours))


@pytest.fixture
def people(client):
    ids = {
        "student": signup(client, "Simon Nolasco", "20240031611@my.xu.edu.ph"),
        "other": signup(client, "Joaquin Bonita", "20240031612@my.xu.edu.ph"),
        "tutor": signup(client, "Zacki Balacuit", "20200031622@my.xu.edu.ph", "tutor", 4),
    }
    heads = {
        "student": login(client, "20240031611@my.xu.edu.ph"),
        "other": login(client, "20240031612@my.xu.edu.ph"),
        "tutor": login(client, "20200031622@my.xu.edu.ph"),
        "admin": login(client, "admin@xu.edu.ph"),
    }
    client.post("/api/v1/tutor-subjects", json={"subject": "Automata Theory"}, headers=heads["tutor"])
    return ids, heads


def post_request(client, heads, who="student"):
    reply = client.post(
        "/api/v1/requests",
        json={
            "subject": "Automata Theory",
            "topic": "Finite automata",
            "preferredSchedule": "Weekdays after 3 PM",
            "mode": "in_person",
            "panel": "peer",
        },
        headers=heads[who],
    )
    assert reply.status_code == 201
    return reply.get_json()["id"]


def offer(client, heads, request_id, hours=24):
    reply = client.post(
        "/api/v1/sessions",
        json={
            "requestId": request_id,
            "startTime": later(hours),
            "durationMinutes": 45,
            "mode": "in_person",
            "place": "Main library reading area",
        },
        headers=heads["tutor"],
    )
    assert reply.status_code == 201
    return reply.get_json()["id"]


def request_status(client, heads, request_id):
    return client.get(f"/api/v1/requests/{request_id}", headers=heads["student"]).get_json()["status"]


def test_register_checks(client):
    bad = client.post("/api/v1/auth/register", json={"name": "A", "email": "a@gmail.com", "password": "short"})
    assert bad.status_code == 400
    assert len(bad.get_json()["details"]) == 3
    signup(client, "Simon Nolasco", "20240031611@my.xu.edu.ph")
    again = client.post(
        "/api/v1/auth/register",
        json={"name": "Simon Nolasco", "email": "20240031611@my.xu.edu.ph", "password": PASSWORD},
    )
    assert again.status_code == 409
    wrong = client.post("/api/v1/auth/login", json={"email": "20240031611@my.xu.edu.ph", "password": "nope"})
    assert wrong.status_code == 401


def test_routes_need_a_token(client):
    assert client.get("/api/v1/requests").status_code == 401


def test_instructor_approval(client, people):
    ids, heads = people
    instructor_id = signup(client, "Euan Mercado", "20100031633@xu.edu.ph", "instructor", 1, approve=False)
    teacher = login(client, "20100031633@xu.edu.ph")
    user = client.get(f"/api/v1/users/{instructor_id}", headers=teacher).get_json()
    assert user["verificationStatus"] == "pending"
    assert client.get("/api/v1/requests", headers=teacher).status_code == 403
    assert client.post("/api/v1/tutor-subjects", json={"subject": "Networking 1"}, headers=teacher).status_code == 403

    own = client.patch(f"/api/v1/users/{instructor_id}", json={"verificationStatus": "verified"}, headers=teacher)
    assert own.status_code == 403
    done = client.patch(
        f"/api/v1/users/{instructor_id}", json={"verificationStatus": "verified"}, headers=heads["admin"]
    )
    assert done.get_json()["verificationStatus"] == "verified"
    assert client.get("/api/v1/requests", headers=teacher).status_code == 200
    pending = client.get("/api/v1/users?verificationStatus=pending", headers=heads["admin"]).get_json()
    assert pending["total"] == 0


def test_session_flow_completes_the_request(client, people):
    ids, heads = people
    request_id = post_request(client, heads)
    first = offer(client, heads, request_id, 24)

    accepted = client.patch(f"/api/v1/sessions/{first}/accept", headers=heads["student"])
    assert accepted.get_json()["status"] == "accepted"
    assert request_status(client, heads, request_id) == "matched"

    changed = client.patch(
        f"/api/v1/sessions/{first}",
        json={"startTime": later(30), "durationMinutes": 60, "mode": "online", "meetingLink": "https://meet.jit.si/x"},
        headers=heads["tutor"],
    )
    body = changed.get_json()
    assert body["status"] == "offered"
    assert body["place"] is None
    assert request_status(client, heads, request_id) == "matched"
    client.patch(f"/api/v1/sessions/{first}/accept", headers=heads["student"])

    with client.application.app_context():
        session = db.session.get(TutorSession, first)
        session.start_time = now() - timedelta(hours=2)
        db.session.commit()

    one = client.patch(f"/api/v1/sessions/{first}/confirm", headers=heads["tutor"])
    assert one.get_json()["status"] == "accepted"
    assert client.patch(f"/api/v1/sessions/{first}/confirm", headers=heads["tutor"]).status_code == 409
    two = client.patch(f"/api/v1/sessions/{first}/confirm", headers=heads["student"])
    assert two.get_json()["status"] == "completed"
    assert request_status(client, heads, request_id) == "completed"

    rated = client.post("/api/v1/feedback", json={"sessionId": first, "rating": 5, "comment": "Great"}, headers=heads["student"])
    assert rated.status_code == 201
    feedback_id = rated.get_json()["id"]
    assert client.post("/api/v1/feedback", json={"sessionId": first, "rating": 4}, headers=heads["student"]).status_code == 409
    edited = client.patch(f"/api/v1/feedback/{feedback_id}", json={"rating": 4}, headers=heads["student"])
    assert edited.get_json()["rating"] == 4
    assert client.patch(f"/api/v1/feedback/{feedback_id}", json={"rating": 1}, headers=heads["tutor"]).status_code == 403

    hours = client.get(f"/api/v1/tutors/{ids['tutor']}/hours", headers=heads["tutor"]).get_json()
    assert hours["totalHours"] == 1.0
    assert hours["sessionsCompleted"] == 1
    assert hours["averageRating"] == 4
    assert client.get(f"/api/v1/tutors/{ids['tutor']}/hours", headers=heads["student"]).status_code == 403

    assert client.delete(f"/api/v1/requests/{request_id}", headers=heads["student"]).status_code == 409


def test_cancelled_session_reopens_the_request(client, people):
    ids, heads = people
    request_id = post_request(client, heads)
    first = offer(client, heads, request_id)
    client.patch(f"/api/v1/sessions/{first}/accept", headers=heads["student"])
    assert request_status(client, heads, request_id) == "matched"
    assert client.post(
        "/api/v1/sessions",
        json={"requestId": request_id, "startTime": later(50), "durationMinutes": 30, "mode": "online", "meetingLink": "https://meet.jit.si/y"},
        headers=heads["tutor"],
    ).status_code == 409
    assert client.delete(f"/api/v1/requests/{request_id}", headers=heads["student"]).status_code == 409

    assert client.delete(f"/api/v1/sessions/{first}", headers=heads["tutor"]).status_code == 204
    assert request_status(client, heads, request_id) == "open"
    assert client.delete(f"/api/v1/sessions/{first}", headers=heads["tutor"]).status_code == 409
    again = offer(client, heads, request_id, 48)
    assert again != first


def test_offer_checks(client, people):
    ids, heads = people
    request_id = post_request(client, heads)
    body = {"requestId": request_id, "startTime": later(24), "durationMinutes": 45, "mode": "in_person"}
    assert client.post("/api/v1/sessions", json=body, headers=heads["tutor"]).status_code == 400
    assert client.post("/api/v1/sessions", json={**body, "place": "Library"}, headers=heads["student"]).status_code == 403
    past = {**body, "place": "Library", "startTime": later(-2)}
    assert client.post("/api/v1/sessions", json=past, headers=heads["tutor"]).status_code == 400
    offer(client, heads, request_id, 24)
    other_request = post_request(client, heads, "other")
    clash = {**body, "requestId": other_request, "place": "Library", "startTime": later(24.2)}
    assert client.post("/api/v1/sessions", json=clash, headers=heads["tutor"]).status_code == 409
    duplicate = {**body, "place": "Library", "startTime": later(60)}
    assert client.post("/api/v1/sessions", json=duplicate, headers=heads["tutor"]).status_code == 409


def test_who_can_view_what(client, people):
    ids, heads = people
    request_id = post_request(client, heads)
    session_id = offer(client, heads, request_id)

    assert client.get(f"/api/v1/users/{ids['tutor']}", headers=heads["student"]).status_code == 403
    assert client.get(f"/api/v1/users/{ids['student']}", headers=heads["student"]).status_code == 200
    assert client.get("/api/v1/users", headers=heads["student"]).status_code == 403

    mine = client.get("/api/v1/sessions", headers=heads["student"]).get_json()
    assert mine["total"] == 1
    assert client.get("/api/v1/sessions", headers=heads["other"]).get_json()["total"] == 0
    assert client.get(f"/api/v1/sessions/{session_id}", headers=heads["other"]).status_code == 403
    assert client.get(f"/api/v1/sessions/{session_id}", headers=heads["tutor"]).status_code == 200

    assert client.get("/api/v1/requests", headers=heads["other"]).get_json()["total"] == 0
    assert client.get("/api/v1/requests", headers=heads["tutor"]).get_json()["total"] == 1
    assert client.get(f"/api/v1/requests/{request_id}", headers=heads["other"]).status_code == 403

    assert client.get("/api/v1/feedback", headers=heads["other"]).status_code == 400
    assert client.get(f"/api/v1/feedback?sessionId={session_id}", headers=heads["other"]).status_code == 403
    assert client.get(f"/api/v1/feedback?tutorId={ids['tutor']}", headers=heads["other"]).status_code == 200


def test_request_edit_and_delete(client, people):
    ids, heads = people
    request_id = post_request(client, heads)
    body = {
        "subject": "Automata Theory",
        "topic": "Regular expressions",
        "preferredSchedule": "Weekends",
        "mode": "online",
        "panel": "peer",
    }
    assert client.put(f"/api/v1/requests/{request_id}", json=body, headers=heads["other"]).status_code == 403
    assert client.put(f"/api/v1/requests/{request_id}", json=body, headers=heads["student"]).status_code == 200
    changed = {**body, "panel": "instructor"}
    assert client.put(f"/api/v1/requests/{request_id}", json=changed, headers=heads["student"]).status_code == 400
    offer(client, heads, request_id)
    assert client.delete(f"/api/v1/requests/{request_id}", headers=heads["admin"]).status_code == 204
    assert client.get("/api/v1/sessions", headers=heads["tutor"]).get_json()["total"] == 0


def test_officer_changes_member_role(client, people):
    ids, heads = people
    org = client.post(
        "/api/v1/organizations",
        json={"name": "XCites", "type": "student_org", "description": "Peer tutoring"},
        headers=heads["admin"],
    )
    assert org.status_code == 201
    org_id = org.get_json()["id"]
    assert client.post("/api/v1/organizations", json={"name": "XCites", "type": "student_org"}, headers=heads["admin"]).status_code == 409
    assert client.post("/api/v1/organizations", json={"name": "Other", "type": "student_org"}, headers=heads["tutor"]).status_code == 403

    members = f"/api/v1/organizations/{org_id}/members"
    assert client.post(members, json={"userId": ids["tutor"], "memberRole": "officer"}, headers=heads["tutor"]).status_code == 403
    assert client.post(members, json={"userId": ids["tutor"], "memberRole": "officer"}, headers=heads["admin"]).status_code == 201
    assert client.post(members, json={"userId": ids["student"], "memberRole": "tutor"}, headers=heads["tutor"]).status_code == 400
    assert client.post(members, json={"userId": ids["student"], "memberRole": "member"}, headers=heads["tutor"]).status_code == 201
    assert client.post(members, json={"userId": ids["student"], "memberRole": "member"}, headers=heads["tutor"]).status_code == 409

    last = client.patch(f"{members}/{ids['tutor']}", json={"memberRole": "member"}, headers=heads["tutor"])
    assert last.status_code == 409
    assert client.patch(f"{members}/{ids['student']}", json={"memberRole": "officer"}, headers=heads["student"]).status_code == 403
    assert client.patch(f"{members}/{ids['other']}", json={"memberRole": "member"}, headers=heads["tutor"]).status_code == 404
    promoted = client.patch(f"{members}/{ids['student']}", json={"memberRole": "member"}, headers=heads["tutor"])
    assert promoted.get_json()["memberRole"] == "member"

    summary = client.get(f"/api/v1/organizations/{org_id}/summary", headers=heads["tutor"])
    assert summary.status_code == 200
    assert client.get(f"/api/v1/organizations/{org_id}/summary", headers=heads["student"]).status_code == 403


def test_organization_requests(client, people):
    ids, heads = people
    org_id = client.post(
        "/api/v1/organizations", json={"name": "XCites", "type": "student_org"}, headers=heads["admin"]
    ).get_json()["id"]
    members = f"/api/v1/organizations/{org_id}/members"
    client.post(members, json={"userId": ids["tutor"], "memberRole": "tutor"}, headers=heads["admin"])
    client.post(members, json={"userId": ids["student"], "memberRole": "member"}, headers=heads["admin"])
    body = {
        "subject": "Automata Theory",
        "topic": "Finite automata",
        "preferredSchedule": "Weekends",
        "mode": "in_person",
        "panel": "organization",
        "organizationId": org_id,
    }
    assert client.post("/api/v1/requests", json=body, headers=heads["other"]).status_code == 403
    created = client.post("/api/v1/requests", json=body, headers=heads["student"])
    assert created.status_code == 201
    assert client.get("/api/v1/requests", headers=heads["tutor"]).get_json()["total"] == 1
    org = client.get(f"/api/v1/organizations/{org_id}", headers=heads["student"]).get_json()
    assert org["tutorCount"] == 1
    assert org["subjects"] == ["Automata Theory"]
    listed = client.get("/api/v1/tutor-subjects", headers=heads["student"]).get_json()["data"][0]
    assert listed["tutorName"] == "Zacki Balacuit"
    assert listed["tutorRole"] == "tutor"
    assert client.get("/api/v1/requests?panel=peer", headers=heads["tutor"]).get_json()["total"] == 0
    without = {k: v for k, v in body.items() if k != "organizationId"}
    assert client.post("/api/v1/requests", json=without, headers=heads["student"]).status_code == 400
    assert client.delete(f"/api/v1/organizations/{org_id}", headers=heads["admin"]).status_code == 409


def test_admin_deletes_a_user(client, people):
    ids, heads = people
    request_id = post_request(client, heads)
    session_id = offer(client, heads, request_id)
    client.patch(f"/api/v1/sessions/{session_id}/accept", headers=heads["student"])
    assert client.delete(f"/api/v1/users/{ids['tutor']}", headers=heads["student"]).status_code == 403
    admin_id = client.get("/api/v1/users?role=admin", headers=heads["admin"]).get_json()["data"][0]["id"]
    assert client.delete(f"/api/v1/users/{admin_id}", headers=heads["admin"]).status_code == 409
    assert client.delete(f"/api/v1/users/{ids['tutor']}", headers=heads["admin"]).status_code == 204
    assert request_status(client, heads, request_id) == "open"
    assert client.get(f"/api/v1/users/{ids['tutor']}", headers=heads["admin"]).status_code == 404
    login_again = client.post("/api/v1/auth/login", json={"email": "20200031622@my.xu.edu.ph", "password": PASSWORD})
    assert login_again.status_code == 401


def finish_session(client, heads, request_id, session_id):
    client.patch(f"/api/v1/sessions/{session_id}/accept", headers=heads["student"])
    with client.application.app_context():
        session = db.session.get(TutorSession, session_id)
        session.start_time = now() - timedelta(hours=2)
        db.session.commit()
    client.patch(f"/api/v1/sessions/{session_id}/confirm", headers=heads["tutor"])
    client.patch(f"/api/v1/sessions/{session_id}/confirm", headers=heads["student"])


def test_own_profile_changes(client, people):
    ids, heads = people
    url = f"/api/v1/users/{ids['student']}"
    changed = client.patch(url, json={"name": "Joaquin B. Bonita", "course": "BS Computer Science", "yearLevel": 2}, headers=heads["student"])
    body = changed.get_json()
    assert body["name"] == "Joaquin B. Bonita"
    assert body["yearLevel"] == 2
    assert client.patch(url, json={"role": "admin"}, headers=heads["student"]).status_code == 403
    assert client.patch(url, json={"verificationStatus": "verified"}, headers=heads["student"]).status_code == 403
    assert client.patch(url, json={"email": "x@xu.edu.ph"}, headers=heads["student"]).status_code == 400
    assert client.patch(url, json={}, headers=heads["student"]).status_code == 400
    assert client.patch(url, json={"role": "tutor"}, headers=heads["student"]).status_code == 400
    switched = client.patch(url, json={"role": "tutor", "specialties": "Web development"}, headers=heads["student"])
    assert switched.get_json()["role"] == "tutor"
    assert switched.get_json()["verificationStatus"] == "pending"
    assert client.get("/api/v1/requests", headers=heads["student"]).status_code == 403
    assert client.patch(f"/api/v1/users/{ids['other']}", json={"name": "Someone Else"}, headers=heads["student"]).status_code == 403


def test_organization_edit_and_delete(client, people):
    ids, heads = people
    org_id = client.post(
        "/api/v1/organizations", json={"name": "XCites", "type": "student_org"}, headers=heads["admin"]
    ).get_json()["id"]
    client.post(f"/api/v1/organizations/{org_id}/members", json={"userId": ids["tutor"], "memberRole": "officer"}, headers=heads["admin"])
    url = f"/api/v1/organizations/{org_id}"
    body = {"name": "XCites Tutors", "type": "student_org", "description": "Peer tutoring"}
    assert client.put(url, json=body, headers=heads["student"]).status_code == 403
    edited = client.put(url, json=body, headers=heads["tutor"])
    assert edited.get_json()["name"] == "XCites Tutors"
    assert client.delete(url, headers=heads["tutor"]).status_code == 403
    assert client.delete(url, headers=heads["admin"]).status_code == 204
    assert client.get(url, headers=heads["admin"]).status_code == 404


def test_subject_rules(client, people):
    ids, heads = people
    assert client.post("/api/v1/tutor-subjects", json={"subject": "automata theory"}, headers=heads["tutor"]).status_code == 409
    assert client.post("/api/v1/tutor-subjects", json={"subject": "Databases"}, headers=heads["student"]).status_code == 403
    listed = client.get(f"/api/v1/tutor-subjects?tutorId={ids['tutor']}", headers=heads["student"]).get_json()
    subject_id = listed["data"][0]["id"]
    assert client.delete(f"/api/v1/tutor-subjects/{subject_id}", headers=heads["other"]).status_code == 403
    assert client.delete(f"/api/v1/tutor-subjects/{subject_id}", headers=heads["tutor"]).status_code == 204
    assert client.get("/api/v1/tutor-subjects", headers=heads["student"]).get_json()["total"] == 0


def test_feedback_lifecycle(client, people):
    ids, heads = people
    request_id = post_request(client, heads)
    session_id = offer(client, heads, request_id)
    assert client.post("/api/v1/feedback", json={"sessionId": session_id, "rating": 5}, headers=heads["student"]).status_code == 409
    finish_session(client, heads, request_id, session_id)
    assert client.post("/api/v1/feedback", json={"sessionId": session_id, "rating": 6}, headers=heads["student"]).status_code == 400
    assert client.post("/api/v1/feedback", json={"sessionId": session_id, "rating": 5}, headers=heads["tutor"]).status_code == 403
    feedback_id = client.post("/api/v1/feedback", json={"sessionId": session_id, "rating": 5, "comment": "Clear"}, headers=heads["student"]).get_json()["id"]
    by_session = client.get(f"/api/v1/feedback?sessionId={session_id}", headers=heads["tutor"]).get_json()
    assert by_session["total"] == 1
    by_tutor = client.get(f"/api/v1/feedback?tutorId={ids['tutor']}", headers=heads["other"]).get_json()
    assert by_tutor["data"][0]["comment"] == "Clear"
    assert client.delete(f"/api/v1/feedback/{feedback_id}", headers=heads["other"]).status_code == 403
    assert client.delete(f"/api/v1/feedback/{feedback_id}", headers=heads["student"]).status_code == 204
    assert client.get(f"/api/v1/feedback/{feedback_id}", headers=heads["student"]).status_code == 404


def test_listing_filters_and_paging(client, people):
    ids, heads = people
    for _ in range(3):
        post_request(client, heads)
    page = client.get("/api/v1/requests?limit=2&page=2", headers=heads["student"]).get_json()
    assert page["total"] == 3
    assert len(page["data"]) == 1
    assert client.get("/api/v1/requests?limit=500", headers=heads["student"]).status_code == 400
    assert client.get("/api/v1/requests?status=nope", headers=heads["student"]).status_code == 400
    assert client.get("/api/v1/requests?subject=automata", headers=heads["tutor"]).get_json()["total"] == 3
    assert client.get("/api/v1/users?search=zacki", headers=heads["admin"]).get_json()["total"] == 1


def test_new_accounts_start_pending(client, people):
    ids, heads = people
    student = {"name": "New Student", "email": "20240031698@my.xu.edu.ph", "password": PASSWORD}
    assert client.post("/api/v1/auth/register", json=student).get_json()["verificationStatus"] == "verified"
    body = {"name": "New Tutor", "email": "20240031699@my.xu.edu.ph", "password": PASSWORD, "role": "tutor", "specialties": "Physics"}
    created = client.post("/api/v1/auth/register", json=body).get_json()
    assert created["verificationStatus"] == "pending"
    mine = login(client, "20240031699@my.xu.edu.ph")
    own = f"/api/v1/users/{created['id']}"
    assert client.get(own, headers=mine).status_code == 200
    assert client.patch(own, json={"name": "New Tutor Name"}, headers=mine).status_code == 200
    assert client.get("/api/v1/requests", headers=mine).status_code == 403
    assert client.get("/api/v1/organizations", headers=mine).status_code == 403
    assert client.get(f"/api/v1/users/{ids['student']}", headers=mine).status_code == 403
    assert client.get(f"/api/v1/users/{ids['other']}", headers=heads["other"]).status_code == 200

    client.patch(own, json={"verificationStatus": "rejected"}, headers=heads["admin"])
    rejected = client.get("/api/v1/requests", headers=mine)
    assert rejected.status_code == 403
    assert "not approved" in rejected.get_json()["message"]

    client.patch(own, json={"verificationStatus": "verified"}, headers=heads["admin"])
    assert client.get("/api/v1/requests", headers=mine).status_code == 200


def test_specialties(client, people):
    ids, heads = people
    body = {"name": "Mark Reyes", "email": "20200031677@my.xu.edu.ph", "password": PASSWORD, "role": "tutor"}
    assert client.post("/api/v1/auth/register", json=body).status_code == 400
    created = client.post("/api/v1/auth/register", json={**body, "specialties": "Python, databases"}).get_json()
    assert created["specialties"] == "Python, databases"
    client.patch(f"/api/v1/users/{created['id']}", json={"verificationStatus": "verified"}, headers=heads["admin"])
    mine = login(client, "20200031677@my.xu.edu.ph")
    client.post("/api/v1/tutor-subjects", json={"subject": "Databases"}, headers=mine)
    listed = client.get("/api/v1/tutor-subjects", headers=heads["student"]).get_json()["data"]
    row = [item for item in listed if item["tutorId"] == created["id"]][0]
    assert row["tutorSpecialties"] == "Python, databases"
    client.patch(f"/api/v1/users/{created['id']}", json={"verificationStatus": "pending"}, headers=heads["admin"])
    listed = client.get("/api/v1/tutor-subjects", headers=heads["student"]).get_json()["data"]
    assert all(item["tutorId"] != created["id"] for item in listed)
