// Rich link preview for shared properties.
//
//   https://your-site/p/<propertyId>   →   rewritten to /api/p?id=<propertyId>
//
// WhatsApp, Telegram, Facebook etc. don't run the React app, so they only see
// the tags in this HTML. We put the property photo, price and key details in
// them, so the pasted link shows up as a photo card with the details. People
// who open the link are sent on to the normal /gallery/<id> page instantly.

import { APPS_SCRIPT_URL } from "../src/lib/config.js";

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function json(text, fallback) {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

// Cloudinary: ask for a 1200×630 crop (the shape link previews use).
function ogImage(url) {
  if (!url) return "";
  const marker = "/image/upload/";
  const i = url.indexOf(marker);
  if (i === -1) return url;
  const at = i + marker.length;
  return `${url.slice(0, at)}c_fill,g_auto,w_1200,h_630,q_auto,f_jpg/${url.slice(at)}`;
}

async function findProperty(id) {
  const res = await fetch(APPS_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "listProperties", payload: {} }),
    redirect: "follow",
  });
  const body = await res.json();
  if (!body.ok || !Array.isArray(body.data)) return null;
  return body.data.find((p) => String(p.id) === String(id)) || null;
}

export default async function handler(req, res) {
  const id = String((req.query && req.query.id) || "").trim();
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  const origin = host ? `https://${host}` : "";
  const target = id ? `/gallery/${encodeURIComponent(id)}` : "/gallery";

  let title = "Middle Class Mediator — Properties in Chennai";
  let desc = "Verified properties with photos, price and location. Tap to see them all.";
  let image = "";

  try {
    const p = id ? await findProperty(id) : null;
    if (p) {
      const attrs = json(p.attributes, {});
      const images = json(p.images, []);
      const first = (Array.isArray(images) && images.find(Boolean)) || p.imageUrl || "";
      const facing = attrs.Facing || attrs.facing || "";
      const sqft = Number(String(p.sqft || "").replace(/[^\d.]/g, "")) || 0;
      const bits = [
        p.location ? `📍 ${p.location}` : "",
        sqft ? `📐 ${sqft.toLocaleString("en-IN")} Sq.ft` : "",
        facing ? `🧭 ${facing} facing` : "",
      ].filter(Boolean);
      title = [p.price ? `${p.price}` : "", p.title || "Property"].filter(Boolean).join(" · ");
      desc = `${bits.join("  •  ")}${bits.length ? " — " : ""}Tap to see all photos & details.`;
      image = ogImage(first);
    }
  } catch {
    // lookup failed: the generic preview below is still fine
  }

  const url = origin ? `${origin}/p/${encodeURIComponent(id)}` : "";
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Middle Class Mediator">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${url ? `<meta property="og:url" content="${esc(url)}">` : ""}
${image ? `<meta property="og:image" content="${esc(image)}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">` : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
${image ? `<meta name="twitter:image" content="${esc(image)}">` : ""}
<meta http-equiv="refresh" content="0;url=${esc(target)}">
</head><body>
<script>location.replace(${JSON.stringify(target)});</script>
<p><a href="${esc(target)}">Open the property</a></p>
</body></html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=86400");
  res.status(200).send(html);
}
