// Private mailer Worker for the website forms. It has no public URL (workers_dev = false, no routes); only the
// site's Pages Functions reach it, through the service binding MAILER. It sends with Cloudflare Email Routing's
// send_email binding, which can deliver ONLY to the destination address fixed in wrangler.toml (a verified
// Email Routing destination). The sender is an address on the site's own domain (Email Routing enabled there).
import { EmailMessage } from "cloudflare:email";

const clean = (s, max = 300) => String(s ?? "").replace(/[\r\n]+/g, " ").slice(0, max).trim();
const isEmail = (s) => /^[^\s@<>"(),;:]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(s) && s.length <= 254;
const b64 = (str) => {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const encWord = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const wrap76 = (s) => s.replace(/.{1,76}/g, "$&\r\n");

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
    let job;
    try { job = await request.json(); } catch { return Response.json({ ok: false, error: "bad json" }, { status: 400 }); }
    const subject = clean(job.subject, 200) || `New website message — ${env.SITE}`;
    const text = String(job.text ?? "").slice(0, 20000);
    const replyTo = isEmail(clean(job.replyTo, 254)) ? clean(job.replyTo, 254) : "";
    const replyName = clean(job.replyName, 100).replace(/["\\]/g, "");
    const to = env.DESTINATION;
    const from = env.FROM;
    const domain = from.split("@")[1];
    const headers = [
      `From: ${encWord(env.FROM_NAME)} <${from}>`,
      `To: <${to}>`,
      replyTo ? `Reply-To: ${replyName ? `"${encWord(replyName)}" ` : ""}<${replyTo}>` : "",
      `Subject: ${encWord(subject)}`,
      `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
      `Message-ID: <${crypto.randomUUID()}@${domain}>`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: base64",
      "X-Website-Form: " + clean(job.kind || "contact", 40),
    ].filter(Boolean);
    const raw = headers.join("\r\n") + "\r\n\r\n" + wrap76(b64(text));
    try {
      await env.SEND.send(new EmailMessage(from, to, raw));
    } catch (e) {
      console.error("send failed:", String(e && e.message || e));
      return Response.json({ ok: false, error: "send failed" }, { status: 502 });
    }
    return Response.json({ ok: true });
  },
};
