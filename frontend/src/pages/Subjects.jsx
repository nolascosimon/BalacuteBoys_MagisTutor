import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function Subjects() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [subject, setSubject] = useState("");
  const [error, setError] = useState("");

  function load() {
    api("GET", "/tutor-subjects?tutorId=" + user.id)
      .then((data) => setItems(data.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);

  async function add(event) {
    event.preventDefault();
    setError("");
    try {
      await api("POST", "/tutor-subjects", { subject });
      setSubject("");
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    setError("");
    try {
      await api("DELETE", "/tutor-subjects/" + id);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h2>My subjects</h2>
      {user.role === "instructor" && user.verificationStatus !== "verified" && (
        <div className="error">Your instructor account is waiting for admin approval.</div>
      )}
      {error && <div className="error">{error}</div>}
      <form className="card row" onSubmit={add}>
        <input placeholder="Subject you can teach" value={subject} onChange={(e) => setSubject(e.target.value)} required />
        <button type="submit">Add</button>
      </form>
      {items.map((item) => (
        <div className="card row" key={item.id}>
          <span>{item.subject}</span>
          <span className="spacer" />
          <button className="danger" onClick={() => remove(item.id)}>
            Remove
          </button>
        </div>
      ))}
      {items.length === 0 && <p>You have not added any subjects.</p>}
    </div>
  );
}
