import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatTime, loadAll, newMeetingLink, toIsoWithOffset } from "../api.js";
import { useAuth } from "../auth.jsx";
import { emailConfirmation } from "../email.js";
import { Alert, Badge, Empty, PageHeader, Where } from "../components.jsx";

export default function Sessions() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [requests, setRequests] = useState({});
  const [reviews, setReviews] = useState({});
  const [edit, setEdit] = useState(null);
  const [rate, setRate] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function load() {
    loadAll("/sessions")
      .then(async (rows) => {
        setItems(rows);
        const found = {};
        for (const session of rows) {
          if (!found[session.requestId]) {
            found[session.requestId] = await api("GET", "/requests/" + session.requestId).catch(() => null);
          }
        }
        setRequests(found);
        const feedback = {};
        for (const session of rows) {
          if (session.status === "completed") {
            feedback[session.id] = await loadAll("/feedback?sessionId=" + session.id).catch(() => []);
          }
        }
        setReviews(feedback);
      })
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);

  async function run(action, message) {
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(message);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function startEdit(session) {
    setEdit({
      id: session.id,
      startTime: "",
      durationMinutes: session.durationMinutes,
      mode: session.mode,
      place: session.place || "",
      meetingLink: session.meetingLink || "",
    });
  }

  function saveEdit(event) {
    event.preventDefault();
    const body = { durationMinutes: Number(edit.durationMinutes), mode: edit.mode };
    if (edit.startTime) body.startTime = toIsoWithOffset(edit.startTime);
    if (edit.mode === "in_person") body.place = edit.place;
    else body.meetingLink = edit.meetingLink;
    run(async () => {
      await api("PATCH", "/sessions/" + edit.id, body);
      setEdit(null);
    }, "Session updated. The student needs to accept it again.");
  }

  function sendRating(event) {
    event.preventDefault();
    const body = { rating: Number(rate.rating), ...(rate.comment ? { comment: rate.comment } : {}) };
    run(async () => {
      if (rate.feedbackId) await api("PATCH", "/feedback/" + rate.feedbackId, body);
      else await api("POST", "/feedback", { sessionId: rate.id, ...body });
      setRate(null);
    }, "Your feedback was saved.");
  }

  return (
    <div>
      <PageHeader title="Sessions" subtitle="Your offered, accepted and finished sessions." />
      <Alert error={error} notice={notice} />

      {edit && (
        <form className="card stack" onSubmit={saveEdit}>
          <h3>Edit session</h3>
          <div className="form-grid">
            <label>
              New start time (leave empty to keep it)
              <input
                type="datetime-local"
                value={edit.startTime}
                onChange={(e) => setEdit({ ...edit, startTime: e.target.value })}
              />
            </label>
            <label>
              Duration in minutes
              <input
                type="number"
                min="15"
                max="240"
                value={edit.durationMinutes}
                onChange={(e) => setEdit({ ...edit, durationMinutes: e.target.value })}
                required
              />
            </label>
            <label>
              Mode
              <select
                value={edit.mode}
                onChange={(e) =>
                  setEdit({
                    ...edit,
                    mode: e.target.value,
                    meetingLink: e.target.value === "online" && !edit.meetingLink ? newMeetingLink() : edit.meetingLink,
                  })
                }
              >
                <option value="in_person">In person</option>
                <option value="online">Online</option>
              </select>
            </label>
            {edit.mode === "in_person" ? (
              <label>
                Place
                <input value={edit.place} onChange={(e) => setEdit({ ...edit, place: e.target.value })} required />
              </label>
            ) : (
              <label>
                Jitsi Meet link
                <input
                  value={edit.meetingLink}
                  onChange={(e) => setEdit({ ...edit, meetingLink: e.target.value })}
                  required
                />
              </label>
            )}
          </div>
          <div className="row">
            <button type="submit">Save</button>
            <button type="button" className="secondary" onClick={() => setEdit(null)}>
              Close
            </button>
          </div>
        </form>
      )}

      {rate && (
        <form className="card stack" onSubmit={sendRating}>
          <h3>{rate.feedbackId ? "Edit your feedback" : "Rate this session"}</h3>
          <label>
            Rating
            <select value={rate.rating} onChange={(e) => setRate({ ...rate, rating: e.target.value })}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Comment (optional)
            <textarea value={rate.comment} onChange={(e) => setRate({ ...rate, comment: e.target.value })} />
          </label>
          <div className="row">
            <button type="submit">Send</button>
            <button type="button" className="secondary" onClick={() => setRate(null)}>
              Close
            </button>
          </div>
        </form>
      )}

      {items.length === 0 && <Empty>No sessions yet.</Empty>}
      {items.map((session) => {
        const request = requests[session.requestId];
        const isTutor = session.tutorId === user.id;
        const isStudent = session.studentId === user.id;
        const active = session.status === "offered" || session.status === "accepted";
        const alreadyConfirmed = isTutor ? session.tutorConfirmed : session.studentConfirmed;
        const feedback = reviews[session.id] || [];
        const mineFeedback = feedback.find((row) => row.raterId === user.id);

        return (
          <div className="card" key={session.id}>
            <div className="card-title">
              <h3>
                {request ? <Link to={"/requests/" + request.id}>{request.subject}</Link> : "Session " + session.id}
              </h3>
              <Badge value={session.status} />
            </div>
            <div className="meta">
              <span>{formatTime(session.startTime)}</span>
              <span>{session.durationMinutes} minutes</span>
              <Where session={session} />
            </div>
            {session.status === "accepted" && (
              <div className="meta">
                <span>Tutor confirmed: {session.tutorConfirmed ? "yes" : "no"}</span>
                <span>Student confirmed: {session.studentConfirmed ? "yes" : "no"}</span>
              </div>
            )}
            <div className="row" style={{ marginTop: 10 }}>
              {isTutor && active && (
                <button className="secondary small" onClick={() => startEdit(session)}>
                  Edit
                </button>
              )}
              {session.status === "accepted" && (isTutor || isStudent) && !alreadyConfirmed && (
                <button
                  className="small"
                  onClick={() => run(() => api("PATCH", "/sessions/" + session.id + "/confirm"), "Confirmed.")}
                >
                  Confirm it happened
                </button>
              )}
              {active && (isTutor || isStudent) && (
                <button
                  className="danger small"
                  onClick={() =>
                    run(async () => {
                      await api("DELETE", "/sessions/" + session.id);
                      emailConfirmation(user, "Session cancelled", request ? request.subject : "Your session", session);
                    }, "Session cancelled.")
                  }
                >
                  Cancel
                </button>
              )}
              {session.status === "offered" && isStudent && (
                <button
                  className="small"
                  onClick={() =>
                    run(async () => {
                      const done = await api("PATCH", "/sessions/" + session.id + "/accept");
                      emailConfirmation(user, "Offer accepted", request ? request.subject : "Your session", done);
                    }, "Offer accepted.")
                  }
                >
                  Accept offer
                </button>
              )}
              {session.status === "completed" && isStudent && !mineFeedback && (
                <button className="small" onClick={() => setRate({ id: session.id, rating: 5, comment: "" })}>
                  Rate this session
                </button>
              )}
            </div>
            {feedback.map((row) => (
              <div className="review" key={row.id}>
                <strong>{row.rating}/5</strong> {row.comment}
                {row.raterId === user.id && (
                  <div className="row" style={{ marginTop: 6 }}>
                    <button
                      className="link-button"
                      onClick={() =>
                        setRate({ id: session.id, feedbackId: row.id, rating: row.rating, comment: row.comment || "" })
                      }
                    >
                      Edit
                    </button>
                    <button
                      className="link-button"
                      onClick={() => run(() => api("DELETE", "/feedback/" + row.id), "Feedback deleted.")}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
