from flask_sqlalchemy import SQLAlchemy

from .timeutil import now, show

db = SQLAlchemy()


def clean(data):
    return {key: value for key, value in data.items() if value is not None}


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(255), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="student")
    verification_status = db.Column(db.String(20), nullable=False, default="pending")
    course = db.Column(db.String(100))
    year_level = db.Column(db.Integer)
    specialties = db.Column(db.String(300))
    deleted = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, nullable=False, default=now)

    def to_dict(self):
        return clean({
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "verificationStatus": self.verification_status,
            "course": self.course,
            "yearLevel": self.year_level,
            "specialties": self.specialties,
            "createdAt": show(self.created_at),
        })


class TutorSubject(db.Model):
    __tablename__ = "tutor_subjects"

    id = db.Column(db.Integer, primary_key=True)
    tutor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    subject = db.Column(db.String(100), nullable=False)

    tutor = db.relationship("User")

    def to_dict(self):
        return clean({
            "id": self.id,
            "tutorId": self.tutor_id,
            "subject": self.subject,
            "tutorName": self.tutor.name,
            "tutorRole": self.tutor.role,
            "tutorCourse": self.tutor.course,
            "tutorYearLevel": self.tutor.year_level,
            "tutorSpecialties": self.tutor.specialties,
        })


class Organization(db.Model):
    __tablename__ = "organizations"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), unique=True, nullable=False)
    type = db.Column(db.String(30), nullable=False)
    description = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, nullable=False, default=now)

    def offered_subjects(self):
        rows = (
            db.session.query(TutorSubject.subject, TutorSubject.tutor_id)
            .join(Member, Member.user_id == TutorSubject.tutor_id)
            .filter(Member.organization_id == self.id, Member.member_role.in_(["tutor", "officer"]))
            .all()
        )
        subjects = sorted({row.subject for row in rows})
        tutors = len({row.tutor_id for row in rows})
        return subjects, tutors

    def to_dict(self):
        subjects, tutors = self.offered_subjects()
        return clean({
            "id": self.id,
            "name": self.name,
            "type": self.type,
            "description": self.description,
            "tutorCount": tutors,
            "subjects": subjects,
            "createdAt": show(self.created_at),
        })


class Member(db.Model):
    __tablename__ = "organization_members"
    __table_args__ = (db.UniqueConstraint("organization_id", "user_id"),)

    id = db.Column(db.Integer, primary_key=True)
    organization_id = db.Column(db.Integer, db.ForeignKey("organizations.id"), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    member_role = db.Column(db.String(20), nullable=False)
    joined_at = db.Column(db.DateTime, nullable=False, default=now)

    user = db.relationship("User")

    def to_dict(self):
        return {
            "userId": self.user_id,
            "name": self.user.name,
            "memberRole": self.member_role,
            "joinedAt": show(self.joined_at),
        }


class HelpRequest(db.Model):
    __tablename__ = "requests"

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    student_year_level = db.Column(db.Integer)
    subject = db.Column(db.String(100), nullable=False)
    topic = db.Column(db.String(200), nullable=False)
    preferred_schedule = db.Column(db.String(200), nullable=False)
    mode = db.Column(db.String(20), nullable=False)
    panel = db.Column(db.String(20), nullable=False)
    organization_id = db.Column(db.Integer, db.ForeignKey("organizations.id"))
    status = db.Column(db.String(20), nullable=False, default="open")
    created_at = db.Column(db.DateTime, nullable=False, default=now)

    def to_dict(self):
        return {
            "id": self.id,
            "studentId": self.student_id,
            "studentYearLevel": self.student_year_level,
            "subject": self.subject,
            "topic": self.topic,
            "preferredSchedule": self.preferred_schedule,
            "mode": self.mode,
            "panel": self.panel,
            "organizationId": self.organization_id,
            "status": self.status,
            "createdAt": show(self.created_at),
        }


class TutorSession(db.Model):
    __tablename__ = "sessions"

    id = db.Column(db.Integer, primary_key=True)
    request_id = db.Column(db.Integer, db.ForeignKey("requests.id"), nullable=False)
    tutor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    start_time = db.Column(db.DateTime, nullable=False)
    duration_minutes = db.Column(db.Integer, nullable=False)
    mode = db.Column(db.String(20), nullable=False)
    place = db.Column(db.String(150))
    meeting_link = db.Column(db.String(500))
    status = db.Column(db.String(20), nullable=False, default="offered")
    student_confirmed = db.Column(db.Boolean, nullable=False, default=False)
    tutor_confirmed = db.Column(db.Boolean, nullable=False, default=False)

    request = db.relationship("HelpRequest")

    def to_dict(self):
        return {
            "id": self.id,
            "requestId": self.request_id,
            "tutorId": self.tutor_id,
            "studentId": self.request.student_id,
            "startTime": show(self.start_time),
            "durationMinutes": self.duration_minutes,
            "mode": self.mode,
            "place": self.place,
            "meetingLink": self.meeting_link,
            "status": self.status,
            "studentConfirmed": self.student_confirmed,
            "tutorConfirmed": self.tutor_confirmed,
        }


class Feedback(db.Model):
    __tablename__ = "feedback"
    __table_args__ = (db.UniqueConstraint("session_id", "rater_id"),)

    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey("sessions.id"), nullable=False)
    rater_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    rating = db.Column(db.Integer, nullable=False)
    comment = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, nullable=False, default=now)

    session = db.relationship("TutorSession")

    def to_dict(self):
        return clean({
            "id": self.id,
            "sessionId": self.session_id,
            "raterId": self.rater_id,
            "rating": self.rating,
            "comment": self.comment,
            "createdAt": show(self.created_at),
        })
