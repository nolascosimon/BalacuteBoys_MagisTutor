import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, loadAll } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Alert, Badge, Empty, PageHeader } from "../components.jsx";

const emptyForm = { name: "", type: "student_org", description: "" };

export default function Organizations() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");

  function load() {
    loadAll("/organizations")
      .then(setItems)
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
      setForm(emptyForm);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <PageHeader title="Organizations" subtitle="Student organizations, departments and instructor groups." />
      <Alert error={error} />
      {user.role === "admin" && (
        <form className="card stack" onSubmit={create}>
          <h3>New organization</h3>
          <div className="form-grid">
            <label>
              Name
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </label>
            <label>
              Type
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="student_org">Student organization</option>
                <option value="department">Department</option>
                <option value="instructor_group">Instructor group</option>
              </select>
            </label>
            <label>
              Description
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
          </div>
          <div>
            <button type="submit">Create</button>
          </div>
        </form>
      )}
      {items.length === 0 && <Empty>No organizations yet.</Empty>}
      <div className="grid">
        {items.map((org) => (
          <div className="card" key={org.id}>
            <div className="card-title">
              <h3>
                <Link to={"/organizations/" + org.id}>{org.name}</Link>
              </h3>
              <Badge value={org.type} />
            </div>
            <div className="muted">{org.description || "No description added"}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
