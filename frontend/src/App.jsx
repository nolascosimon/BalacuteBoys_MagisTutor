import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Requests from "./pages/Requests.jsx";
import RequestDetail from "./pages/RequestDetail.jsx";
import Sessions from "./pages/Sessions.jsx";
import Subjects from "./pages/Subjects.jsx";
import Hours from "./pages/Hours.jsx";
import Organizations from "./pages/Organizations.jsx";
import OrganizationDetail from "./pages/OrganizationDetail.jsx";
import Admin from "./pages/Admin.jsx";

function NavBar() {
  const { user, logout } = useAuth();
  const helper = user.role === "tutor" || user.role === "instructor";
  return (
    <nav className="nav">
      <strong>MagisTutor</strong>
      <Link to="/requests">Requests</Link>
      <Link to="/sessions">Sessions</Link>
      <Link to="/organizations">Organizations</Link>
      {helper && <Link to="/subjects">My subjects</Link>}
      {helper && <Link to="/hours">My hours</Link>}
      {user.role === "admin" && <Link to="/admin">Admin</Link>}
      <span className="spacer" />
      <span>
        {user.name} ({user.role})
      </span>
      <button onClick={logout}>Log out</button>
    </nav>
  );
}

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <p className="page">Loading...</p>;

  if (!user) {
    return (
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  return (
    <>
      <NavBar />
      <main className="page">
        <Routes>
          <Route path="/requests" element={<Requests />} />
          <Route path="/requests/:id" element={<RequestDetail />} />
          <Route path="/sessions" element={<Sessions />} />
          <Route path="/subjects" element={<Subjects />} />
          <Route path="/hours" element={<Hours />} />
          <Route path="/organizations" element={<Organizations />} />
          <Route path="/organizations/:id" element={<OrganizationDetail />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/requests" />} />
        </Routes>
      </main>
    </>
  );
}
