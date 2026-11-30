import { Link } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { Badge } from "../components.jsx";

export default function Pending() {
  const { user } = useAuth();
  const rejected = user.verificationStatus === "rejected";

  return (
    <div className="card status-card">
      <Badge value={user.verificationStatus} />
      <h2>{rejected ? "Your account was not approved" : "Waiting for admin approval"}</h2>
      <p className="muted">
        {rejected
          ? "An admin did not approve this account. Update your profile details and ask an admin to review it again."
          : "An admin has to verify your account before you can see offers, send requests, or book sessions."}
      </p>
      <Link to="/profile">
        <button type="button" className="secondary">
          Edit my profile
        </button>
      </Link>
    </div>
  );
}
