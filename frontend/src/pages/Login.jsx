import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { Alert, BrandMark } from "../components.jsx";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="auth-layout">
      <div className="auth-side">
        <BrandMark />
        <h1>
          Learn together, the <span>Magis</span> way.
        </h1>
        <p>Find peer tutors, instructors and organizations at Xavier University who can help you with your subjects.</p>
        <ul className="auth-points">
          <li>Free for every XU student</li>
          <li>Tutors and instructors are approved by an admin</li>
          <li>Confirmed sessions count as volunteer hours</li>
        </ul>
      </div>
      <div className="auth-main">
        <div className="auth-card">
          <h2>Welcome back</h2>
          <p className="muted">Log in with your XU email.</p>
          <form className="stack" onSubmit={submit}>
            <label>
              XU email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label>
              Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <Alert error={error} />
            <button type="submit">Log in</button>
          </form>
          <p className="switch">
            No account yet? <Link to="/register">Create one</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
