import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Alert, BrandMark } from "../components.jsx";

export default function Register() {
  const navigate = useNavigate();
  const { login } = useAuth();
    const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "student",
    course: "",
    yearLevel: 1,
    specialties: "",
  });
  const [submitted, setSubmitted] = useState(false);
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
    if (body.role === "student" || !body.specialties.trim()) delete body.specialties;
    try {
      await api("POST", "/auth/register", body);
      if (body.role === "student") {
        await login(body.email, body.password);
        navigate("/offers");
      } else {
        setSubmitted(true);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  if (submitted) {
    return (
      <div className="auth-layout">
        <div className="auth-side">
          <BrandMark />
          <h1>Almost there.</h1>
          <p>Your account was created and is waiting for an admin to approve it.</p>
        </div>
        <div className="auth-main">
          <div className="auth-card">
            <h2>Waiting for approval</h2>
            <p className="muted">
              You can log in once an admin verifies your account. Until then you can only see your own profile.
            </p>
            <Link to="/">
              <button type="button">Go to log in</button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-layout">
      <div className="auth-side">
        <BrandMark />
        <h1>Join MagisTutor.</h1>
        <p>Students ask for help, tutors and instructors offer their time, and organizations keep track of the hours.</p>
        <ul className="auth-points">
          <li>Free for every XU student</li>
          <li>Tutors and instructors are approved by an admin</li>
          <li>Confirmed sessions count as volunteer hours</li>
        </ul>
      </div>
      <div className="auth-main">
        <div className="auth-card">
          <h2>Create an account</h2>
          <p className="muted">Use your XU email address.</p>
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
              <input
                type="password"
                value={form.password}
                onChange={(e) => change("password", e.target.value)}
                required
              />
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
            {form.role !== "student" && (
              <label>
                Specialties and skills
                <textarea
                  rows="3"
                  maxLength="300"
                  placeholder="Example: Calculus, Python, data structures"
                  value={form.specialties}
                  onChange={(e) => change("specialties", e.target.value)}
                  required
                />
              </label>
            )}
            {form.role !== "student" && (
              <div className="alert notice">An admin has to approve tutor and instructor accounts before use.</div>
            )}
            <Alert error={error} />
            <button type="submit">Register</button>
          </form>
          <p className="switch">
            Already registered? <Link to="/">Log in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
