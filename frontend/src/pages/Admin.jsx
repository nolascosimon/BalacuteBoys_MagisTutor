import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function Admin() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ role: "", verificationStatus: "", search: "" });
  const [error, setError] = useState("");

  function load() {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => value && params.set(key, value));
    api("GET", "/users?" + params)
      .then((data) => setUsers(data.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, [filters]);

  async function run(action) {
    setError("");
    try {
      await action();
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (user.role !== "admin") return <p>Only admins can open this page.</p>;

  return (
    <div>
      <h2>Users</h2>
      {error && <div className="error">{error}</div>}
      <div className="card row">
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
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Verification</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {users.map((item) => (
            <tr key={item.id}>
              <td>{item.id}</td>
              <td>{item.name}</td>
              <td>{item.email}</td>
              <td>{item.role}</td>
              <td>{item.verificationStatus || "-"}</td>
              <td className="row">
                {item.role === "instructor" && item.verificationStatus !== "verified" && (
                  <button
                    onClick={() => run(() => api("PATCH", "/users/" + item.id, { verificationStatus: "verified" }))}
                  >
                    Approve
                  </button>
                )}
                {item.role === "instructor" && item.verificationStatus === "pending" && (
                  <button
                    className="plain"
                    onClick={() => run(() => api("PATCH", "/users/" + item.id, { verificationStatus: "rejected" }))}
                  >
                    Reject
                  </button>
                )}
                {item.id !== user.id && (
                  <button className="danger" onClick={() => run(() => api("DELETE", "/users/" + item.id))}>
                    Delete
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
