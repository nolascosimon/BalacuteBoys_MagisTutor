import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function Hours() {
  const { user } = useAuth();
  const [range, setRange] = useState({ from: "", to: "" });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  function load() {
    const params = new URLSearchParams();
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
    api("GET", "/tutors/" + user.id + "/hours?" + params)
      .then(setData)
      .catch((err) => setError(err.message));
  }

  useEffect(load, [range]);

  return (
    <div>
      <h2>My volunteer hours</h2>
      {error && <div className="error">{error}</div>}
      <div className="card row">
        <label>
          From
          <input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        </label>
        <label>
          To
          <input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        </label>
      </div>
      {data && (
        <>
          <div className="card">
            <div>Total hours: {data.totalHours}</div>
            <div>Sessions completed: {data.sessionsCompleted}</div>
            <div>Average rating: {data.averageRating ?? "no ratings yet"}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Subject</th>
                <th>Hours</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((entry) => (
                <tr key={entry.sessionId}>
                  <td>{entry.date}</td>
                  <td>{entry.subject}</td>
                  <td>{entry.hours}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
