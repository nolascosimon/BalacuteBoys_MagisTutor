import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function Organizations() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ name: "", type: "student_org", description: "" });
  const [error, setError] = useState("");

  function load() {
    api("GET", "/organizations")
      .then((data) => setItems(data.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);

  async function create(event) {
    event.preventDefault();
    setError("");
    const body = { ...form };
    if (!body.description) delete body.description;
    try {
      await api("POST", "/organizations", body);
      setForm({ name: "", type: "student_org", description: "" });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h2>Organizations</h2>
      {error && <div className="error">{error}</div>}
      {user.role === "admin" && (
        <form className="card stack" onSubmit={create}>
          <h3>New organization</h3>
          <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="student_org">Student organization</option>
            <option value="department">Department</option>
            <option value="instructor_group">Instructor group</option>
          </select>
          <input
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <button type="submit">Create</button>
        </form>
      )}
      {items.map((org) => (
        <div className="card" key={org.id}>
          <h3>
            <Link to={"/organizations/" + org.id}>{org.name}</Link> <span className="badge">{org.type}</span>
          </h3>
          <div>{org.description}</div>
        </div>
      ))}
    </div>
  );
}
