import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, formatTime, loadAll } from "../api.js";
import { useAuth } from "../auth.jsx";
import { emailConfirmation } from "../email.js";
import { Alert, Avatar, Badge, Empty, PageHeader, Where } from "../components.jsx";

const TABS = [
  { key: "tutor", label: "Peer tutors" },
  { key: "instructor", label: "Instructors" },
  { key: "organization", label: "Organizations" },
];

function groupTutors(rows) {
  const found = {};
  rows.forEach((row) => {
    if (!found[row.tutorId]) {
      found[row.tutorId] = {
        id: row.tutorId,
        name: row.tutorName,
        role: row.tutorRole,
        course: row.tutorCourse,
        yearLevel: row.tutorYearLevel,
        specialties: row.tutorSpecialties,
        subjects: [],
      };
    }
    found[row.tutorId].subjects.push(row.subject);
  });
  return Object.values(found);
}

function Reviews({ tutorId }) {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    loadAll("/feedback?tutorId=" + tutorId)
      .then(setRows)
      .catch(() => setRows([]));
  }, [tutorId]);

  if (rows === null) return <div className="muted">Loading reviews...</div>;
  if (rows.length === 0) return <div className="muted">No reviews yet.</div>;
  const average = (rows.reduce((sum, row) => sum + row.rating, 0) / rows.length).toFixed(1);
  return (
    <div>
      <div className="muted">
        Average {average}/5 from {rows.length} {rows.length === 1 ? "review" : "reviews"}
      </div>
      {rows.slice(0, 5).map((row) => (
        <div className="review" key={row.id}>
          <strong>{row.rating}/5</strong> {row.comment}
        </div>
      ))}
    </div>
  );
}

function describe(person) {
  const parts = [];
  if (person.course) parts.push(person.course);
  if (person.yearLevel) parts.push("Year " + person.yearLevel);
  return parts.join(" | ") || "No details added";
}

export default function Offers() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState("tutor");
  const [search, setSearch] = useState("");
  const [tutors, setTutors] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [requests, setRequests] = useState({});
  const [open, setOpen] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isStudent = user.role === "student";

  function load() {
    loadAll("/tutor-subjects")
      .then((rows) => setTutors(groupTutors(rows)))
      .catch((err) => setError(err.message));
    loadAll("/organizations")
      .then(setOrgs)
      .catch((err) => setError(err.message));
    if (isStudent) {
      loadAll("/sessions?status=offered")
        .then((rows) => setIncoming(rows.filter((row) => row.studentId === user.id)))
        .catch(() => setIncoming([]));
      loadAll("/requests")
        .then((rows) => {
          const byId = {};
          rows.forEach((row) => (byId[row.id] = row));
          setRequests(byId);
        })
        .catch(() => setRequests({}));
    }
  }

  useEffect(load, []);

  async function accept(id) {
    setError("");
    setNotice("");
    try {
      const done = await api("PATCH", "/sessions/" + id + "/accept");
      const request = requests[done.requestId];
      emailConfirmation(user, "Offer accepted", request ? request.subject : "Your session", done);
      setNotice("Offer accepted. You can find it under Sessions.");
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function askFor(panel, subject, organizationId) {
    navigate("/requests", { state: { panel, subject, organizationId } });
  }

  const word = search.trim().toLowerCase();
  const people = tutors
    .filter((person) => person.role === tab)
    .filter(
      (person) =>
        !word ||
        person.name.toLowerCase().includes(word) ||
        person.subjects.some((subject) => subject.toLowerCase().includes(word))
    );
  const groups = orgs.filter(
    (org) =>
      !word ||
      org.name.toLowerCase().includes(word) ||
      (org.subjects || []).some((subject) => subject.toLowerCase().includes(word))
  );
  const tutorName = (id) => (tutors.find((person) => person.id === id) || {}).name || "A tutor";

  return (
    <div>
      <PageHeader title="Offers" subtitle="See who can help you and what they teach." />
      <Alert error={error} notice={notice} />

      {isStudent && incoming.length > 0 && (
        <>
          <h3 className="section-title">Offers for your requests</h3>
          {incoming.map((session) => {
            const request = requests[session.requestId];
            return (
              <div className="card offer-banner" key={session.id}>
                <div className="card-title">
                  <h3>{request ? request.subject : "Request " + session.requestId}</h3>
                  <Badge value="offered" />
                </div>
                <div className="meta">
                  <span>From {tutorName(session.tutorId)}</span>
                  <span>{formatTime(session.startTime)}</span>
                  <span>{session.durationMinutes} minutes</span>
                  <Where session={session} />
                </div>
                <div className="row">
                  <button className="small" onClick={() => accept(session.id)}>
                    Accept offer
                  </button>
                  <Link to={"/requests/" + session.requestId}>View request</Link>
                </div>
              </div>
            );
          })}
        </>
      )}

      <div className="toolbar" style={{ marginTop: 24 }}>
        <div className="tabs">
          {TABS.map((item) => (
            <button
              key={item.key}
              className={tab === item.key ? "tab active" : "tab"}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <input placeholder="Search name or subject" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {tab !== "organization" && people.length === 0 && (
        <Empty>
          {tab === "tutor" ? "No peer tutors have added subjects yet." : "No verified instructors have added subjects yet."}
        </Empty>
      )}

      {tab !== "organization" && (
        <div className="grid">
          {people.map((person) => (
            <div className="card" key={person.id}>
              <div className="person">
                <Avatar name={person.name} large />
                <div>
                  <h3>{person.name}</h3>
                  <Badge value={person.role} />
                </div>
              </div>
              <div className="muted">{describe(person)}</div>
              {person.specialties && (
                <div className="specialties">
                  <strong>Specialties:</strong> {person.specialties}
                </div>
              )}
              <div className="chips">
                {person.subjects.map((subject) => (
                  <span className="chip" key={subject}>
                    {subject}
                  </span>
                ))}
              </div>
              <div className="push row">
                {isStudent && (
                  <button
                    className="secondary small"
                    onClick={() => askFor(person.role === "tutor" ? "peer" : "instructor", person.subjects[0])}
                  >
                    Request help
                  </button>
                )}
                <button className="link-button" onClick={() => setOpen(open === person.id ? null : person.id)}>
                  {open === person.id ? "Hide reviews" : "Reviews"}
                </button>
              </div>
              {open === person.id && <Reviews tutorId={person.id} />}
            </div>
          ))}
        </div>
      )}

      {tab === "organization" && groups.length === 0 && <Empty>No organizations yet.</Empty>}

      {tab === "organization" && (
        <div className="grid">
          {groups.map((org) => (
            <div className="card" key={org.id}>
              <div className="card-title">
                <h3>{org.name}</h3>
                <Badge value={org.type} />
              </div>
              <div className="muted">{org.description || "No description added"}</div>
              <div className="meta">
                <span>
                  {org.tutorCount || 0} {org.tutorCount === 1 ? "tutor" : "tutors"}
                </span>
              </div>
              <div className="chips">
                {(org.subjects || []).map((subject) => (
                  <span className="chip" key={subject}>
                    {subject}
                  </span>
                ))}
              </div>
              <div className="push row">
                {isStudent && (
                  <button
                    className="secondary small"
                    onClick={() => askFor("organization", (org.subjects || [])[0], org.id)}
                  >
                    Request help
                  </button>
                )}
                <Link to={"/organizations/" + org.id}>View details</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
