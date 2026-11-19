import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "student",
    course: "",
    yearLevel: 1,
  });
  const [error, setError] = useState("");

  function change(field, value) {
    setForm({ ...form, [field]: value });
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    const body = { ...form, yearLevel: Number(form.yearLevel) };
    if (!body.course) delete body.course;
    if (body.role === "instructor") delete body.yearLevel;
    try {
      await api("POST", "/auth/register", body);
      navigate("/");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="card auth">
      <h2>Create an account</h2>
      <form className="stack" onSubmit={submit}>
        <label>
          Full name
          <input value={form.name} onChange={(e) => change("name", e.target.value)} required />
        </label>
        <label>
          XU email
          <input type="email" value={form.email} onChange={(e) => change("email", e.target.value)} required />
        </label>
        <label>
          Password
          <input type="password" value={form.password} onChange={(e) => change("password", e.target.value)} required />
        </label>
        <label>
          Role
          <select value={form.role} onChange={(e) => change("role", e.target.value)}>
            <option value="student">Student</option>
            <option value="tutor">Tutor</option>
            <option value="instructor">Instructor</option>
          </select>
        </label>
        <label>
          {form.role === "instructor" ? "Department" : "Course"}
          <input value={form.course} onChange={(e) => change("course", e.target.value)} />
        </label>
        {form.role !== "instructor" && (
          <label>
            Year level
            <select value={form.yearLevel} onChange={(e) => change("yearLevel", e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        {form.role === "instructor" && <p>Instructor accounts must be approved by an admin before use.</p>}
        {error && <div className="error">{error}</div>}
        <button type="submit">Register</button>
      </form>
      <p>
        Already registered? <Link to="/">Log in</Link>
      </p>
    </div>
  );
}
