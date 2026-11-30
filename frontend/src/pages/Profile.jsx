import { useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Alert, Avatar, Badge, PageHeader } from "../components.jsx";

export default function Profile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    name: user.name,
    course: user.course || "",
    yearLevel: user.yearLevel || 1,
    role: user.role,
    specialties: user.specialties || "",
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const canSwitch = user.role === "student" || user.role === "tutor";
  const helper = user.role === "tutor" || user.role === "instructor";
  const hasYear = user.role !== "instructor" && user.role !== "admin";

  async function save(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const body = { name: form.name };
    if (form.course) body.course = form.course;
    if (hasYear) body.yearLevel = Number(form.yearLevel);
    if (canSwitch && form.role !== user.role) body.role = form.role;
    if ((helper || body.role === "tutor") && form.specialties.trim()) body.specialties = form.specialties;
    try {
      const updated = await api("PATCH", "/users/" + user.id, body);
      setUser(updated);
      setNotice("Your profile was saved.");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <PageHeader title="My profile" subtitle="Update how you appear to other people." />
      <Alert error={error} notice={notice} />
      <form className="card stack" onSubmit={save}>
        <div className="person">
          <Avatar name={user.name} large />
          <div>
            <h3>{user.email}</h3>
            <Badge value={user.role} />
          </div>
        </div>
        <div className="form-grid">
          <label>
            Full name
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label>
            {user.role === "instructor" ? "Department" : "Course"}
            <input value={form.course} onChange={(e) => setForm({ ...form, course: e.target.value })} />
          </label>
          {hasYear && (
            <label>
              Year level
              <select value={form.yearLevel} onChange={(e) => setForm({ ...form, yearLevel: e.target.value })}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {canSwitch && (
            <label>
              Account type
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="student">Student</option>
                <option value="tutor">Tutor</option>
              </select>
            </label>
          )}
        </div>
        {(helper || form.role === "tutor") && (
          <label>
            Specialties and skills
            <textarea
              rows="3"
              maxLength="300"
              value={form.specialties}
              onChange={(e) => setForm({ ...form, specialties: e.target.value })}
            />
          </label>
        )}
        <div>
          <button type="submit">Save changes</button>
        </div>
      </form>
    </div>
  );
}
