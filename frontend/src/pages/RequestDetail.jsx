import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, formatTime, toIsoWithOffset } from "../api.js";
import { useAuth } from "../auth.jsx";

const emptyOffer = { startTime: "", durationMinutes: 60, mode: "in_person", place: "", meetingLink: "" };

export default function RequestDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [offers, setOffers] = useState([]);
  const [offer, setOffer] = useState(emptyOffer);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState("");

  function load() {
    api("GET", "/requests/" + id)
      .then(setItem)
      .catch((err) => setError(err.message));
    api("GET", "/sessions?requestId=" + id)
      .then((data) => setOffers(data.data))
      .catch(() => setOffers([]));
  }

  useEffect(load, [id]);

  async function run(action) {
    setError("");
    try {
      await action();
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function sendOffer(event) {
    event.preventDefault();
    const body = {
      requestId: Number(id),
      startTime: toIsoWithOffset(offer.startTime),
      durationMinutes: Number(offer.durationMinutes),
      mode: offer.mode,
    };
    if (offer.mode === "in_person") body.place = offer.place;
    else body.meetingLink = offer.meetingLink;
    run(async () => {
      await api("POST", "/sessions", body);
      setOffer(emptyOffer);
    });
  }

  function saveEdit(event) {
    event.preventDefault();
    run(async () => {
      await api("PUT", "/requests/" + id, {
        subject: edit.subject,
        topic: edit.topic,
        preferredSchedule: edit.newSchedule
          ? formatTime(toIsoWithOffset(edit.newSchedule))
          : edit.preferredSchedule,
        mode: edit.mode,
        panel: item.panel,
        ...(item.organizationId ? { organizationId: item.organizationId } : {}),
      });
      setEdit(null);
    });
  }

  async function remove() {
    setError("");
    try {
      await api("DELETE", "/requests/" + id);
      navigate("/requests");
    } catch (err) {
      setError(err.message);
    }
  }

  if (!item) return <div className="error">{error || "Loading..."}</div>;

  const mine = item.studentId === user.id;
  const helper = user.role === "tutor" || user.role === "instructor";
  const canOffer = helper && !mine && item.status === "open";

  return (
    <div>
      <h2>
        {item.subject} <span className="badge">{item.status}</span>
      </h2>
      {error && <div className="error">{error}</div>}

      {edit ? (
        <form className="card stack" onSubmit={saveEdit}>
          <label>
            Subject
            <input value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} required />
          </label>
          <label>
            Topic
            <input value={edit.topic} onChange={(e) => setEdit({ ...edit, topic: e.target.value })} required />
          </label>
          <label>
            Preferred schedule (now: {edit.preferredSchedule})
            <input
              type="datetime-local"
              value={edit.newSchedule || ""}
              onChange={(e) => setEdit({ ...edit, newSchedule: e.target.value })}
            />
          </label>
          <select value={edit.mode} onChange={(e) => setEdit({ ...edit, mode: e.target.value })}>
            <option value="in_person">In person</option>
            <option value="online">Online</option>
          </select>
          <div className="row">
            <button type="submit">Save</button>
            <button type="button" className="plain" onClick={() => setEdit(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="card">
          <div>Topic: {item.topic}</div>
          <div>Mode: {item.mode === "online" ? "Online" : "In person"}</div>
          <div>Panel: {item.panel}</div>
          <div>Preferred schedule: {item.preferredSchedule}</div>
          <div>Posted {formatTime(item.createdAt)}</div>
          {(mine || user.role === "admin") && (
            <div className="row" style={{ marginTop: 12 }}>
              {mine && item.status === "open" && <button onClick={() => setEdit(item)}>Edit</button>}
              <button className="danger" onClick={remove}>
                Delete
              </button>
            </div>
          )}
        </div>
      )}

      <h3>Offers and sessions</h3>
      {offers.length === 0 && <p>No offers yet.</p>}
      {offers.map((session) => (
        <div className="card" key={session.id}>
          <div>
            {formatTime(session.startTime)} for {session.durationMinutes} minutes{" "}
            <span className="badge">{session.status}</span>
          </div>
          <div>{session.mode === "online" ? session.meetingLink : session.place}</div>
          {mine && session.status === "offered" && (
            <button onClick={() => run(() => api("PATCH", "/sessions/" + session.id + "/accept"))}>
              Accept this offer
            </button>
          )}
        </div>
      ))}

      {canOffer && (
        <form className="card stack" onSubmit={sendOffer}>
          <h3>Offer a session</h3>
          <label>
            Start time
            <input
              type="datetime-local"
              value={offer.startTime}
              onChange={(e) => setOffer({ ...offer, startTime: e.target.value })}
              required
            />
          </label>
          <label>
            Duration in minutes
            <input
              type="number"
              min="15"
              max="240"
              value={offer.durationMinutes}
              onChange={(e) => setOffer({ ...offer, durationMinutes: e.target.value })}
              required
            />
          </label>
          <select value={offer.mode} onChange={(e) => setOffer({ ...offer, mode: e.target.value })}>
            <option value="in_person">In person</option>
            <option value="online">Online</option>
          </select>
          {offer.mode === "in_person" ? (
            <label>
              Place
              <input value={offer.place} onChange={(e) => setOffer({ ...offer, place: e.target.value })} required />
            </label>
          ) : (
            <label>
              Meeting link (Jitsi Meet)
              <input
                value={offer.meetingLink}
                onChange={(e) => setOffer({ ...offer, meetingLink: e.target.value })}
                placeholder="https://meet.jit.si/..."
                required
              />
            </label>
          )}
          <button type="submit">Send offer</button>
        </form>
      )}
    </div>
  );
}
