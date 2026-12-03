# FVG Acquisitions — website

Static mirror of the FVG Acquisitions real-estate site, migrated off Manus hosting to GitHub (source) + Netlify (hosting). SPA routing via `_redirects`.

## Hosting and publishing (since 2026-12-02)

Cloudflare Pages project `fvgacquisitions` (Netlify is gone; `netlify.toml` and `_redirects` are leftovers and are not uploaded).
Publish from this folder:

```bash
export PATH="$HOME/.hermes/node/bin:$PATH" CLOUDFLARE_ACCOUNT_ID=3bc7efef192d8068a5f5a7a4df9705b0
rm -rf dist && mkdir dist && cp -R index.html assets manus-storage dist/
npx wrangler@4 pages deploy dist --project-name fvgacquisitions --branch main
```

Run it locally with the forms working: `(cd mailer && npx wrangler@4 dev --port 8811)` in one terminal, then
`npx wrangler@4 pages dev --port 8821` here (local email is written to an .eml file, nothing is sent).

## Forms (2026-12-03)

Covers the contact form (/contact). The bundle's submit handler posts the fields to `/api/contact` (`functions/api/contact.js`) and shows "Thank You!" only when that succeeds, otherwise a short error line.
Every submission is emailed to **fvgestates@gmail.com** (the address the site shows) with every field, the page and the time;
Reply-To is the visitor's email when given. Hidden honeypot field `fvg_hp`: if filled, the request is accepted
and dropped. Required fields and length limits are checked; anything but POST gets 405.

How it is delivered: Pages Functions cannot hold a `send_email` binding, so the function passes the message over
the service binding `MAILER` (`wrangler.toml`) to the private Worker `fvgacquisitions-mailer` (`mailer/`, no public URL),
which sends from `forms@fvgacquisitions.com` through Cloudflare Email Routing (enabled on the fvgacquisitions.com zone). It can only
deliver to the destination fixed in `mailer/wrangler.toml`, which must be a verified Email Routing destination.

To change where messages go: add and verify the new address under Cloudflare → Email → Email Routing →
Destination addresses, change `destination_address` and `DESTINATION` in `mailer/wrangler.toml`, then
`cd mailer && npx wrangler@4 deploy`. No change to the site is needed.
