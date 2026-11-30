import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, formatTime, newMeetingLink, toIsoWithOffset } from "../api.js";
import { useAuth } from "../auth.jsx";
import { emailConfirmation } from "../email.js";
import { Alert, Badge, Empty, PageHeader, Where } from "../components.jsx";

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
      const created = await api("POST", "/sessions", body);
      emailConfirmation(user, "Session offer sent", item.subject, created);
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

  if (!item) return <Alert error={error || "Loading..."} />;

  const mine = item.studentId === user.id;
  const helper = user.role === "tutor" || user.role === "instructor";
  const canOffer = helper && !mine && item.status === "open";

  return (
    <div>
      <PageHeader title={item.subject} subtitle={item.topic}>
        <Badge value={item.status} />
      </PageHeader>
      <Alert error={error} />

      {edit ? (
        <form className="card stack" onSubmit={saveEdit}>
          <h3>Edit request</h3>
          <div className="form-grid">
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
            <label>
              Mode
              <select value={edit.mode} onChange={(e) => setEdit({ ...edit, mode: e.target.value })}>
                <option value="in_person">In person</option>
                <option value="online">Online</option>
              </select>
            </label>
          </div>
          <div className="row">
            <button type="submit">Save</button>
            <button type="button" className="secondary" onClick={() => setEdit(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="card">
          <div className="meta">
            <span>{item.mode === "online" ? "Online" : "In person"}</span>
            <span>{item.panel} panel</span>
            <span>{item.preferredSchedule}</span>
            <span>Posted {formatTime(item.createdAt)}</span>
          </div>
          {(mine || user.role === "admin") && (
            <div className="row" style={{ marginTop: 12 }}>
              {mine && item.status === "open" && (
                <button className="secondary small" onClick={() => setEdit(item)}>
                  Edit
                </button>
              )}
              <button className="danger small" onClick={remove}>
                Delete
              </button>
            </div>
          )}
        </div>
      )}

      <h3 className="section-title">Offers and sessions</h3>
      {offers.length === 0 && <Empty>No offers yet.</Empty>}
      {offers.map((session) => (
        <div className="card" key={session.id}>
          <div className="card-title">
            <h3>{formatTime(session.startTime)}</h3>
            <Badge value={session.status} />
          </div>
          <div className="meta">
            <span>{session.durationMinutes} minutes</span>
            <Where session={session} />
          </div>
          {mine && session.status === "offered" && (
            <button
              className="small"
              onClick={() =>
                run(async () => {
                  const done = await api("PATCH", "/sessions/" + session.id + "/accept");
                  emailConfirmation(user, "Offer accepted", item.subject, done);
                })
              }
            >
              Accept this offer
            </button>
          )}
        </div>
      ))}

      {canOffer && (
        <form className="card stack" onSubmit={sendOffer}>
          <h3>Offer a session</h3>
          <div className="form-grid">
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
            <label>
              Mode
              <select
                value={offer.mode}
                onChange={(e) =>
                  setOffer({
                    ...offer,
                    mode: e.target.value,
                    meetingLink: e.target.value === "online" && !offer.meetingLink ? newMeetingLink() : offer.meetingLink,
                  })
                }
              >
                <option value="in_person">In person</option>
                <option value="online">Online</option>
              </select>
            </label>
            {offer.mode === "in_person" ? (
              <label>
                Place
                <input value={offer.place} onChange={(e) => setOffer({ ...offer, place: e.target.value })} required />
              </label>
            ) : (
              <label>
                Jitsi Meet link (created for you)
                <input
                  value={offer.meetingLink}
                  onChange={(e) => setOffer({ ...offer, meetingLink: e.target.value })}
                  placeholder="https://meet.jit.si/..."
                  required
                />
              </label>
            )}
          </div>
          <div>
            <button type="submit">Send offer</button>
          </div>
        </form>
      )}
    </div>
  );
}
