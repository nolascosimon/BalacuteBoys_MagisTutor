import { useEffect, useState } from "react";
import { api, loadAll } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Alert, Avatar, Badge, Empty, PageHeader } from "../components.jsx";

function Approvals({ user }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  function load() {
    loadAll("/users?verificationStatus=pending")
      .then(setRows)
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);

  async function decide(id, status) {
    setError("");
    try {
      await api("PATCH", "/users/" + id, { verificationStatus: status });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (rows === null) return <p className="muted">Loading...</p>;

  return (
    <div>
      <Alert error={error} />
      {rows.length === 0 ? (
        <Empty>No accounts are waiting for approval.</Empty>
      ) : (
        rows.map((item) => (
          <div className="card" key={item.id}>
            <div className="person">
              <Avatar name={item.name} large />
              <div>
                <h3>{item.name}</h3>
                <div className="muted">{item.email}</div>
              </div>
              <Badge value={item.role} />
            </div>
            <div className="muted">
              {[item.course, item.yearLevel ? "Year " + item.yearLevel : ""].filter(Boolean).join(" | ") ||
                "No details added"}
            </div>
            {item.specialties && (
              <div className="specialties">
                <strong>Specialties:</strong> {item.specialties}
              </div>
            )}
            <div className="row push">
              <button className="small" onClick={() => decide(item.id, "verified")}>
                Approve
              </button>
              <button className="secondary small" onClick={() => decide(item.id, "rejected")}>
                Reject
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState("pending");
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ role: "", verificationStatus: "", search: "" });
  const [error, setError] = useState("");

  function load() {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => value && params.set(key, value));
    loadAll("/users?" + params)
      .then(setUsers)
      .catch((err) => setError(err.message));
  }

  useEffect(load, [filters, tab]);

  async function run(action) {
    setError("");
    try {
      await action();
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (user.role !== "admin") return <Alert error="Only admins can open this page." />;

  return (
    <div>
      <PageHeader title="Admin" subtitle="Approve tutors and instructors and manage users." />
      <div className="tabs">
        <button className={tab === "pending" ? "tab active" : "tab"} onClick={() => setTab("pending")}>
          Pending approvals
        </button>
        <button className={tab === "users" ? "tab active" : "tab"} onClick={() => setTab("users")}>
          All users
        </button>
      </div>
      {tab === "pending" && <Approvals user={user} />}
      {tab === "users" && (
        <>
      <Alert error={error} />
      <div className="filters">
        <input
          placeholder="Search name or email"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />
        <select value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })}>
          <option value="">Any role</option>
          <option value="student">Student</option>
          <option value="tutor">Tutor</option>
          <option value="instructor">Instructor</option>
          <option value="admin">Admin</option>
        </select>
        <select
          value={filters.verificationStatus}
          onChange={(e) => setFilters({ ...filters, verificationStatus: e.target.value })}
        >
          <option value="">Any verification</option>
          <option value="pending">Pending</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      {users.length === 0 ? (
        <Empty>No users found.</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Role</th>
                <th>Verification</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((item) => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td>
                    <div className="row">
                      <Avatar name={item.name} />
                      <div>
                        <strong>{item.name}</strong>
                        <div className="muted">{item.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge value={item.role === "admin" ? "completed" : item.role} />
                  </td>
                  <td>{item.verificationStatus ? <Badge value={item.verificationStatus} /> : "-"}</td>
                  <td>
                    <div className="row">
                      {item.role !== "admin" && item.verificationStatus !== "verified" && (
                        <button
                          className="small"
                          onClick={() => run(() => api("PATCH", "/users/" + item.id, { verificationStatus: "verified" }))}
                        >
                          Approve
                        </button>
                      )}
                      {item.role !== "admin" && item.verificationStatus === "pending" && (
                        <button
                          className="secondary small"
                          onClick={() => run(() => api("PATCH", "/users/" + item.id, { verificationStatus: "rejected" }))}
                        >
                          Reject
                        </button>
                      )}
                      {item.id !== user.id && (
                        <button className="danger small" onClick={() => run(() => api("DELETE", "/users/" + item.id))}>
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
        </>
      )}
    </div>
  );
}
