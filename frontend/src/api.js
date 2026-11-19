const BASE = "/api/v1";

export async function api(method, path, body) {
  const headers = {};
  const token = localStorage.getItem("token");
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";

  const reply = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (reply.status === 204) return null;
  const data = await reply.json();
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
