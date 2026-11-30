import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { Alert, Avatar, Badge, Empty, PageHeader } from "../components.jsx";

export default function OrganizationDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [edit, setEdit] = useState(null);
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

  function saveOrg(event) {
    event.preventDefault();
    run(async () => {
      const body = { name: edit.name, type: edit.type };
      if (edit.description) body.description = edit.description;
      await api("PUT", "/organizations/" + id, body);
      setEdit(null);
    });
  }

  async function removeOrg() {
    setError("");
    try {
      await api("DELETE", "/organizations/" + id);
      navigate("/organizations");
    } catch (err) {
      setError(err.message);
    }
  }

  if (!org) return <Alert error={error || "Loading..."} />;

  return (
    <div>
      <PageHeader title={org.name} subtitle={org.description}>
        <Badge value={org.type} />
      </PageHeader>
      <Alert error={error} />

      {manager && !edit && (
        <div className="row" style={{ marginBottom: 14 }}>
          <button
            className="secondary small"
            onClick={() => setEdit({ name: org.name, type: org.type, description: org.description || "" })}
          >
            Edit organization
          </button>
          {user.role === "admin" && (
            <button className="danger small" onClick={removeOrg}>
              Delete organization
            </button>
          )}
        </div>
      )}

      {edit && (
        <form className="card stack" onSubmit={saveOrg}>
          <h3>Edit organization</h3>
          <div className="form-grid">
            <label>
              Name
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />
            </label>
            <label>
              Type
              <select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>
                <option value="student_org">Student organization</option>
                <option value="department">Department</option>
                <option value="instructor_group">Instructor group</option>
              </select>
            </label>
            <label>
              Description
              <input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            </label>
          </div>
          <div className="row">
            <button type="submit">Save</button>
            <button type="button" className="secondary" onClick={() => setEdit(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="card">
        <h3>What this organization offers</h3>
        <div className="meta">
          <span>
            {org.tutorCount || 0} {org.tutorCount === 1 ? "tutor" : "tutors"}
          </span>
        </div>
        <div className="chips">
          {(org.subjects || []).length === 0 && <span className="muted">No subjects yet.</span>}
          {(org.subjects || []).map((subject) => (
            <span className="chip" key={subject}>
              {subject}
            </span>
          ))}
        </div>
      </div>

      {summary && (
        <div className="card">
          <h3>Summary</h3>
          <div className="stats">
            <div className="stat">
              <strong>{summary.openRequests}</strong>
              <span>Open requests</span>
            </div>
            <div className="stat">
              <strong>{summary.completedSessions}</strong>
              <span>Completed sessions</span>
            </div>
            <div className="stat">
              <strong>{summary.totalVolunteerHours}</strong>
              <span>Volunteer hours</span>
            </div>
            <div className="stat">
              <strong>{summary.activeTutors}</strong>
              <span>Active tutors</span>
            </div>
            <div className="stat">
              <strong>{summary.averageRating ?? "-"}</strong>
              <span>Average rating</span>
            </div>
          </div>
        </div>
      )}

      <h3 className="section-title">Members</h3>
      {members.length === 0 && (
        <Empty>{manager ? "No members yet." : "Only members and admins can see the member list."}</Empty>
      )}
      {members.length > 0 && (
        <div className="table-wrap">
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
                  <td>
                    <div className="row">
                      <Avatar name={member.name} />
                      {member.name}
                    </div>
                  </td>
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
                      <Badge value={member.memberRole} />
                    )}
                  </td>
                  {manager && (
                    <td>
                      <button
                        className="danger small"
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
        </div>
      )}

      {manager && (
        <form className="card stack" onSubmit={add} style={{ marginTop: 16 }}>
          <h3>Add a member</h3>
          <div className="form-grid">
            <label>
              User ID (from the Admin page)
              <input
                type="number"
                value={newMember.userId}
                onChange={(e) => setNewMember({ ...newMember, userId: e.target.value })}
                required
              />
            </label>
            <label>
              Role
              <select
                value={newMember.memberRole}
                onChange={(e) => setNewMember({ ...newMember, memberRole: e.target.value })}
              >
                <option value="member">member</option>
                <option value="tutor">tutor</option>
                <option value="officer">officer</option>
              </select>
            </label>
          </div>
          <div>
            <button type="submit">Add member</button>
          </div>
        </form>
      )}
    </div>
  );
}
