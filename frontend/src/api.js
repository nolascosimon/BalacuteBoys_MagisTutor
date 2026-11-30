const BASE = "/api/v1";

export async function api(method, path, body) {
  const headers = {};
  const token = localStorage.getItem("token");
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";

  let reply;
  try {
    reply = await fetch(BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new Error("Cannot reach the server. Make sure the backend is running.");
  }

  if (reply.status === 204) return null;
  let data;
  try {
    data = await reply.json();
  } catch (err) {
    throw new Error("The server did not answer. Make sure the backend is running.");
  }
  if (reply.status === 401 && token) {
    localStorage.clear();
    window.location.href = "/";
  }
  if (!reply.ok) {
    const detail = data.details && data.details.length ? ": " + data.details.map((d) => d.issue).join(", ") : "";
    throw new Error((data.message || "Request failed") + detail);
  }
  return data;
}

export function formatTime(value) {
  return new Date(value).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
}

export function toIsoWithOffset(localValue) {
  return localValue + ":00+08:00";
}

export async function loadAll(path) {
  const joiner = path.includes("?") ? "&" : "?";
  let rows = [];
  let page = 1;
  while (true) {
    const data = await api("GET", path + joiner + "limit=100&page=" + page);
    rows = rows.concat(data.data);
    if (rows.length >= data.total || data.data.length === 0) return rows;
    page += 1;
  }
}

export function newMeetingLink() {
  const letters = "abcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  for (let i = 0; i < 10; i++) code += letters[Math.floor(Math.random() * letters.length)];
  return "https://meet.jit.si/MagisTutor-" + code;
}
