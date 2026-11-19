import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatTime, toIsoWithOffset } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function Sessions() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [requests, setRequests] = useState({});
  const [edit, setEdit] = useState(null);
  const [rate, setRate] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function load() {
    api("GET", "/sessions")
      .then(async (data) => {
        setItems(data.data);
        const found = {};
        for (const session of data.data) {
          if (!found[session.requestId]) {
            found[session.requestId] = await api("GET", "/requests/" + session.requestId).catch(() => null);
          }
        }
        setRequests(found);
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
    run(async () => {
      await api("POST", "/feedback", {
        sessionId: rate.id,
        rating: Number(rate.rating),
        ...(rate.comment ? { comment: rate.comment } : {}),
      });
      setRate(null);
    }, "Thanks for your feedback.");
  }

  return (
    <div>
      <h2>Sessions</h2>
      {error && <div className="error">{error}</div>}
      {notice && <div className="notice">{notice}</div>}

      {items.map((session) => {
        const request = requests[session.requestId];
        const isTutor = session.tutorId === user.id;
        const isStudent = session.studentId === user.id;
        const active = session.status === "offered" || session.status === "accepted";
        const alreadyConfirmed = isTutor ? session.tutorConfirmed : session.studentConfirmed;

        return (
          <div className="card" key={session.id}>
            <h3>
              {request ? <Link to={"/requests/" + request.id}>{request.subject}</Link> : "Session " + session.id}{" "}
              <span className="badge">{session.status}</span>
            </h3>
            <div>
              {formatTime(session.startTime)} for {session.durationMinutes} minutes
            </div>
            <div>{session.mode === "online" ? session.meetingLink : session.place}</div>
            {session.status === "accepted" && (
              <div>
                Tutor confirmed: {session.tutorConfirmed ? "yes" : "no"} | Student confirmed:{" "}
                {session.studentConfirmed ? "yes" : "no"}
              </div>
            )}
            <div className="row" style={{ marginTop: 10 }}>
              {isTutor && active && <button onClick={() => startEdit(session)}>Edit</button>}
              {session.status === "accepted" && (isTutor || isStudent) && !alreadyConfirmed && (
                <button onClick={() => run(() => api("PATCH", "/sessions/" + session.id + "/confirm"), "Confirmed.")}>
                  Confirm it happened
                </button>
              )}
              {active && (isTutor || isStudent) && (
                <button
                  className="danger"
                  onClick={() => run(() => api("DELETE", "/sessions/" + session.id), "Session cancelled.")}
                >
                  Cancel
                </button>
              )}
              {session.status === "completed" && isStudent && (
                <button onClick={() => setRate({ id: session.id, rating: 5, comment: "" })}>Rate this session</button>
              )}
            </div>
          </div>
        );
      })}
      {items.length === 0 && <p>No sessions yet.</p>}

      {edit && (
        <form className="card stack" onSubmit={saveEdit}>
          <h3>Edit session</h3>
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
          <select value={edit.mode} onChange={(e) => setEdit({ ...edit, mode: e.target.value })}>
            <option value="in_person">In person</option>
            <option value="online">Online</option>
          </select>
          {edit.mode === "in_person" ? (
            <input
              placeholder="Place"
              value={edit.place}
              onChange={(e) => setEdit({ ...edit, place: e.target.value })}
              required
            />
          ) : (
            <input
              placeholder="Meeting link"
              value={edit.meetingLink}
              onChange={(e) => setEdit({ ...edit, meetingLink: e.target.value })}
              required
            />
          )}
          <div className="row">
            <button type="submit">Save</button>
            <button type="button" className="plain" onClick={() => setEdit(null)}>
              Close
            </button>
          </div>
        </form>
      )}

      {rate && (
        <form className="card stack" onSubmit={sendRating}>
          <h3>Rate this session</h3>
          <select value={rate.rating} onChange={(e) => setRate({ ...rate, rating: e.target.value })}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <textarea
            placeholder="Comment (optional)"
            value={rate.comment}
            onChange={(e) => setRate({ ...rate, comment: e.target.value })}
          />
          <div className="row">
            <button type="submit">Send</button>
            <button type="button" className="plain" onClick={() => setRate(null)}>
              Close
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
