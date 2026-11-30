import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, formatTime, loadAll, toIsoWithOffset } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Alert, Badge, Empty, PageHeader } from "../components.jsx";

const emptyForm = { subject: "", topic: "", preferredSchedule: "", mode: "in_person", panel: "peer", organizationId: "" };

export default function Requests() {
  const { user } = useAuth();
  const location = useLocation();
  const picked = location.state || {};
  const [items, setItems] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [filters, setFilters] = useState({ subject: "", status: "", panel: "" });
  const [form, setForm] = useState({
    ...emptyForm,
    subject: picked.subject || "",
    panel: picked.panel || "peer",
    organizationId: picked.organizationId || "",
  });
  const [error, setError] = useState("");

  function load() {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => value && params.set(key, value));
    api("GET", "/requests?" + params)
      .then((data) => setItems(data.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, [filters]);

  useEffect(() => {
    if (user.role === "student") {
      loadAll("/organizations").then(setOrgs);
    }
  }, []);

  async function create(event) {
    event.preventDefault();
    setError("");
    const body = { ...form, preferredSchedule: formatTime(toIsoWithOffset(form.preferredSchedule)) };
    if (body.panel === "organization") body.organizationId = Number(body.organizationId);
    else delete body.organizationId;
    try {
      await api("POST", "/requests", body);
      setForm(emptyForm);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <PageHeader title="Help requests" subtitle="Ask for help or see what other students need." />
      <Alert error={error} />

      {user.role === "student" && (
        <form className="card stack" onSubmit={create}>
          <h3>New request</h3>
          <div className="form-grid">
            <label>
              Subject
              <input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
            </label>
            <label>
              Topic
              <input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} required />
            </label>
            <label>
              Preferred schedule
              <input
                type="datetime-local"
                value={form.preferredSchedule}
                onChange={(e) => setForm({ ...form, preferredSchedule: e.target.value })}
                required
              />
            </label>
            <label>
              Mode
              <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                <option value="in_person">In person</option>
                <option value="online">Online</option>
              </select>
            </label>
            <label>
              Ask a
              <select value={form.panel} onChange={(e) => setForm({ ...form, panel: e.target.value })}>
                <option value="peer">Peer tutor</option>
                <option value="instructor">Instructor</option>
                <option value="organization">Organization</option>
              </select>
            </label>
            {form.panel === "organization" && (
              <label>
                Organization
                <select
                  value={form.organizationId}
                  onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
                  required
                >
                  <option value="">Choose organization</option>
                  {orgs.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div>
            <button type="submit">Post request</button>
          </div>
        </form>
      )}

      <div className="filters">
        <input
          placeholder="Search subject"
          value={filters.subject}
          onChange={(e) => setFilters({ ...filters, subject: e.target.value })}
        />
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">Any status</option>
          <option value="open">Open</option>
          <option value="matched">Matched</option>
          <option value="completed">Completed</option>
        </select>
        <select value={filters.panel} onChange={(e) => setFilters({ ...filters, panel: e.target.value })}>
          <option value="">Any panel</option>
          <option value="peer">Peer</option>
          <option value="instructor">Instructor</option>
          <option value="organization">Organization</option>
        </select>
      </div>

      {items.length === 0 && <Empty>No requests to show.</Empty>}
      {items.map((item) => (
        <div className="card" key={item.id}>
          <div className="card-title">
            <h3>
              <Link to={"/requests/" + item.id}>{item.subject}</Link>
            </h3>
            <Badge value={item.status} />
          </div>
          <div>{item.topic}</div>
          <div className="meta">
            <span>{item.mode === "online" ? "Online" : "In person"}</span>
            <span>{item.panel} panel</span>
            <span>{item.preferredSchedule}</span>
            <span>Posted {formatTime(item.createdAt)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
