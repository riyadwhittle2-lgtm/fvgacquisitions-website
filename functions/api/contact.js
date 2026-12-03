// fvgacquisitions.com contact form endpoint: POST /api/contact with the form fields as JSON. Emails the submission
// through the private mailer Worker (service binding MAILER), which sends via Cloudflare Email Routing to the site's
// own inbox. Answers {"ok":true} or {"ok":false,"error":"..."}. Honeypot field: fvg_hp (filled = silently dropped).
const SITE = "fvgacquisitions.com";
const MAX_BODY = 20000;
const FIELDS = [
  ["name", "Name"], ["phone", "Phone"], ["email", "Email"], ["address", "Property address"],
  ["propertyType", "Property type"], ["situation", "Situation"], ["timeline", "Timeline"], ["message", "Message"],
];
const REQUIRED = ["name", "phone", "address"];
const LONG = new Set(["message"]);
const isEmail = (s) => /^[^\s@<>"(),;:]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(s) && s.length <= 254;
const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" },
});

export async function onRequestPost({ request, env }) {
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "Your message is too long." }, 413);
  let input;
  try { input = JSON.parse(raw); } catch { return json({ ok: false, error: "Please fill in the form and try again." }, 400); }
  if (!input || typeof input !== "object" || Array.isArray(input)) return json({ ok: false, error: "Please fill in the form and try again." }, 400);
  if (input.fvg_hp) return json({ ok: true }); // bot: accept silently, send nothing

  const data = {};
  for (const [k] of FIELDS) {
    const v = input[k];
    if (v === undefined || v === null) continue;
    if (typeof v !== "string" && typeof v !== "number") return json({ ok: false, error: "Please check the form and try again." }, 400);
    const s = String(v).trim();
    if (s.length > (LONG.has(k) ? 5000 : 300)) return json({ ok: false, error: "One of the fields is too long." }, 400);
    if (s) data[k] = s;
  }
  for (const k of REQUIRED) if (!data[k]) return json({ ok: false, error: "Please fill in all required fields." }, 400);
  if (data.email && !isEmail(data.email)) return json({ ok: false, error: "Please enter a valid email address." }, 400);

  const now = new Date();
  let page = typeof input.page === "string" && input.page.startsWith(`https://${SITE}`) ? input.page.slice(0, 300) : "";
  if (!page) page = request.headers.get("Referer") || `https://${SITE}/contact`;
  const lines = [`New contact form message from ${SITE}`, ""];
  for (const [k, label] of FIELDS) {
    if (!data[k]) continue;
    lines.push(LONG.has(k) ? `${label}:\n${data[k]}\n` : `${label}: ${data[k]}`);
  }
  lines.push("", `Page: ${page}`,
    `Sent: ${now.toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "full", timeStyle: "long" })} (${now.toISOString()})`,
    "", data.email ? "Reply to this email to answer the visitor directly." : "The visitor left no email address; call them back.");

  if (!env.MAILER) return json({ ok: false, error: "Sorry, your message could not be sent. Please try again." }, 500);
  try {
    const r = await env.MAILER.fetch("https://mailer/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "contact", subject: `New contact form message — ${SITE} (${data.name})`,
        text: lines.join("\n"), replyTo: data.email || "", replyName: data.name,
      }),
    });
    const res = await r.json().catch(() => ({}));
    if (!r.ok || !res.ok) throw new Error("mailer said no");
  } catch (e) {
    console.error("contact send failed:", String(e && e.message || e));
    return json({ ok: false, error: "Sorry, your message could not be sent. Please try again." }, 502);
  }
  return json({ ok: true });
}

export function onRequest() {
  return json({ ok: false, error: "Method Not Allowed" }, 405);
}
