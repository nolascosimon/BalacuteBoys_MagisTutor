import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

export default function OrganizationDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [newMember, setNewMember] = useState({ userId: "", memberRole: "member" });
  const [error, setError] = useState("");

  function load() {
    setError("");
    api("GET", "/organizations/" + id)
      .then(setOrg)
      .catch((err) => setError(err.message));
    api("GET", "/organizations/" + id + "/members")
      .then((data) => setMembers(data.data))
      .catch(() => setMembers([]));
    api("GET", "/organizations/" + id + "/summary")
      .then(setSummary)
      .catch(() => setSummary(null));
  }

  useEffect(load, [id]);

  const mine = members.find((m) => m.userId === user.id);
  const manager = user.role === "admin" || (mine && mine.memberRole === "officer");

  async function run(action) {
    setError("");
    try {
      await action();
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function add(event) {
    event.preventDefault();
    run(async () => {
      await api("POST", "/organizations/" + id + "/members", {
        userId: Number(newMember.userId),
        memberRole: newMember.memberRole,
      });
      setNewMember({ userId: "", memberRole: "member" });
    });
  }

  if (!org) return <div className="error">{error || "Loading..."}</div>;

  return (
    <div>
      <h2>{org.name}</h2>
      <p>{org.description}</p>
      {error && <div className="error">{error}</div>}

      {summary && (
        <div className="card">
          <h3>Summary</h3>
          <div>Open requests: {summary.openRequests}</div>
          <div>Completed sessions: {summary.completedSessions}</div>
          <div>Total volunteer hours: {summary.totalVolunteerHours}</div>
          <div>Active tutors: {summary.activeTutors}</div>
          <div>Average rating: {summary.averageRating ?? "no ratings yet"}</div>
        </div>
      )}

      <h3>Members</h3>
      {members.length === 0 && (
        <p>{manager ? "No members yet." : "Only members and admins can see the member list."}</p>
      )}
      {members.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              {manager && <th></th>}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.userId}>
                <td>{member.name}</td>
                <td>
                  {manager ? (
                    <select
                      value={member.memberRole}
                      onChange={(e) =>
                        run(() =>
                          api("PATCH", "/organizations/" + id + "/members/" + member.userId, {
                            memberRole: e.target.value,
                          })
                        )
                      }
                    >
                      <option value="officer">officer</option>
                      <option value="tutor">tutor</option>
                      <option value="member">member</option>
                    </select>
                  ) : (
                    member.memberRole
                  )}
                </td>
                {manager && (
                  <td>
                    <button
                      className="danger"
                      onClick={() => run(() => api("DELETE", "/organizations/" + id + "/members/" + member.userId))}
                    >
                      Remove
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {manager && (
        <form className="card row" onSubmit={add} style={{ marginTop: 12 }}>
          <input
            type="number"
            placeholder="User ID (from the Admin page)"
            value={newMember.userId}
            onChange={(e) => setNewMember({ ...newMember, userId: e.target.value })}
            required
          />
          <select value={newMember.memberRole} onChange={(e) => setNewMember({ ...newMember, memberRole: e.target.value })}>
            <option value="member">member</option>
            <option value="tutor">tutor</option>
            <option value="officer">officer</option>
          </select>
          <button type="submit">Add member</button>
        </form>
      )}
    </div>
  );
}
