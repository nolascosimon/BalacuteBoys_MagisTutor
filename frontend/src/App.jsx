import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import { Avatar, BrandMark } from "./components.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Offers from "./pages/Offers.jsx";
import Requests from "./pages/Requests.jsx";
import RequestDetail from "./pages/RequestDetail.jsx";
import Sessions from "./pages/Sessions.jsx";
import Subjects from "./pages/Subjects.jsx";
import Hours from "./pages/Hours.jsx";
import Organizations from "./pages/Organizations.jsx";
import OrganizationDetail from "./pages/OrganizationDetail.jsx";
import Admin from "./pages/Admin.jsx";
import Profile from "./pages/Profile.jsx";
import Pending from "./pages/Pending.jsx";

function NavBar() {
  const { user, logout } = useAuth();
  const verified = user.verificationStatus === "verified";
  const helper = user.role === "tutor" || user.role === "instructor";
  const link = ({ isActive }) => (isActive ? "nav-link active" : "nav-link");

  return (
    <nav className="nav">
      <NavLink to="/offers" className="brand">
        <img className="logo-nav" src="/logo.png" alt="MagisTutor" />
      </NavLink>
      {verified && (
        <>
          <NavLink to="/offers" className={link}>
            Offers
          </NavLink>
          <NavLink to="/requests" className={link}>
            Requests
          </NavLink>
          <NavLink to="/sessions" className={link}>
            Sessions
          </NavLink>
          <NavLink to="/organizations" className={link}>
            Organizations
          </NavLink>
        </>
      )}
      {verified && helper && (
        <NavLink to="/subjects" className={link}>
          My subjects
        </NavLink>
      )}
      {verified && helper && (
        <NavLink to="/hours" className={link}>
          My hours
        </NavLink>
      )}
      {user.role === "admin" && (
        <NavLink to="/admin" className={link}>
          Admin
        </NavLink>
      )}
      <span className="spacer" />
      <NavLink to="/profile" className="user-chip">
        <Avatar name={user.name} />
        <div>
          <strong>{user.name}</strong>
          <small>{user.role}</small>
        </div>
      </NavLink>
      <button className="secondary small" onClick={logout}>
        Log out
      </button>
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

  if (user.verificationStatus !== "verified") {
    return (
      <>
        <NavBar />
        <main className="page">
          <Routes>
            <Route path="/profile" element={<Profile />} />
            <Route path="*" element={<Pending />} />
          </Routes>
        </main>
      </>
    );
  }

  return (
    <>
      <NavBar />
      <main className="page">
        <Routes>
          <Route path="/offers" element={<Offers />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/requests/:id" element={<RequestDetail />} />
          <Route path="/sessions" element={<Sessions />} />
          <Route path="/subjects" element={<Subjects />} />
          <Route path="/hours" element={<Hours />} />
          <Route path="/organizations" element={<Organizations />} />
          <Route path="/organizations/:id" element={<OrganizationDetail />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<Navigate to="/offers" />} />
        </Routes>
      </main>
    </>
  );
}
