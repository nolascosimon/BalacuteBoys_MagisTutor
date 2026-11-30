import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Alert, Empty, PageHeader } from "../components.jsx";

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
      <PageHeader title="My volunteer hours" subtitle="Hours from sessions that were completed." />
      <Alert error={error} />
      <div className="filters">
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
            <div className="stats">
              <div className="stat">
                <strong>{data.totalHours}</strong>
                <span>Total hours</span>
              </div>
              <div className="stat">
                <strong>{data.sessionsCompleted}</strong>
                <span>Sessions completed</span>
              </div>
              <div className="stat">
                <strong>{data.averageRating ?? "-"}</strong>
                <span>Average rating</span>
              </div>
            </div>
          </div>
          {data.entries.length === 0 ? (
            <Empty>No completed sessions in this range.</Empty>
          ) : (
            <div className="table-wrap">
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
            </div>
          )}
        </>
      )}
    </div>
  );
}
