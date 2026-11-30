export function Badge({ value }) {
  return <span className={"badge badge-" + value}>{value.replace(/_/g, " ")}</span>;
}

export function Avatar({ name, large }) {
  const letters = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  return <span className={large ? "avatar large" : "avatar"}>{letters}</span>;
}

export function Alert({ error, notice }) {
  return (
    <>
      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert notice">{notice}</div>}
    </>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-header">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function BrandMark() {
  return <img className="logo-card" src="/logo.png" alt="MagisTutor" />;
}

export function Where({ session }) {
  if (session.mode === "online") {
    return (
      <a href={session.meetingLink} target="_blank" rel="noreferrer">
        Join call
      </a>
    );
  }
  return <span>{session.place}</span>;
}
