import { useEffect, useState } from "react";
import { api, loadAll } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Alert, Empty, PageHeader } from "../components.jsx";

export default function Subjects() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [subject, setSubject] = useState("");
  const [error, setError] = useState("");

  function load() {
    loadAll("/tutor-subjects?tutorId=" + user.id)
      .then(setItems)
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
      <PageHeader title="My subjects" subtitle="Students see these on the Offers page." />
      {user.role === "instructor" && user.verificationStatus !== "verified" && (
        <Alert error="Your instructor account is waiting for admin approval." />
      )}
      <Alert error={error} />
      <form className="card row" onSubmit={add}>
        <input
          style={{ flex: 1, minWidth: 220 }}
          placeholder="Subject you can teach"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          required
        />
        <button type="submit">Add subject</button>
      </form>
      {items.length === 0 && <Empty>You have not added any subjects.</Empty>}
      <div className="grid">
        {items.map((item) => (
          <div className="card" key={item.id}>
            <div className="card-title">
              <h3>{item.subject}</h3>
              <button className="danger small" onClick={() => remove(item.id)}>
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
