import { formatTime } from "./api.js";

const SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID;
const TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
const PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

export async function sendEmail(params) {
  if (!SERVICE_ID || !TEMPLATE_ID || !PUBLIC_KEY) return false;
  try {
    const reply = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: SERVICE_ID,
        template_id: TEMPLATE_ID,
        user_id: PUBLIC_KEY,
        template_params: params,
      }),
    });
    return reply.ok;
  } catch (err) {
    return false;
  }
}

function describeSession(session) {
  const where = session.mode === "online" ? "Join link: " + session.meetingLink : "Place: " + session.place;
  return formatTime(session.startTime) + " for " + session.durationMinutes + " minutes. " + where;
}

export function emailConfirmation(user, title, subject, session) {
  return sendEmail({
    to_name: user.name,
    to_email: user.email,
    title,
    message: subject + ": " + describeSession(session),
  });
}
