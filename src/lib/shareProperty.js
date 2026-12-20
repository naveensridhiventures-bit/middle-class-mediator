import { normalize, specsFor, highlightsFor } from "./gallery";
import { optimizedImageUrl } from "./cloudinary";
import { ADMIN_WHATSAPP_NUMBER, APP_NAME } from "./config";
import { whatsappLink } from "./whatsapp";

// Sharing a property = a good-looking photo card + a tidy caption + a link.
//  • On a phone the share sheet opens with the CARD IMAGE and the caption, so
//    in WhatsApp the customer sees the photo, price and key details at once.
//  • The link (/p/<id>) also shows a rich preview (photo, price, location) when
//    it is pasted into WhatsApp on its own — see api/p.js.

const NAVY = "#1B2A4A";
const GOLD = "#C89B3C";
const CREAM = "#FAF6EF";

/** Public link used in shared messages (gives a rich preview in WhatsApp). */
export const shareLink = (id) => `${window.location.origin}/p/${encodeURIComponent(id)}`;
/** The whole property gallery. */
export const galleryLink = () => `${window.location.origin}/gallery`;
const TAGLINE = "Trusted Deals • Prime Locations • Smooth Negotiation";
const prettyPhone = (n) => `+${n}`.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
const inr = (v) => `₹${Math.round(v).toLocaleString("en-IN")}`;

const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, "");
/** Highlights that don't just repeat a spec chip (e.g. "East facing"). */
function freshHighlights(l) {
  const seen = detailBits(l).map(norm);
  return highlightsFor(l).map((h) => h.text).filter((t) => !seen.includes(norm(t)));
}

function detailBits(l) {
  const bits = specsFor(l).map((s) => s.text);
  if (l.type && !bits.length) bits.push(l.type);
  return bits;
}

/**
 * The WhatsApp caption: an eye-catching headline, the key facts on short emoji
 * lines, highlights, then the property link AND the full gallery link.
 */
export function shareCaption(l) {
  const lines = [];
  const line = "━━━━━━━━━━━━━━━";
  lines.push(l.sold ? "🔴 *SOLD OUT — similar options available*" : "✨ *PROPERTY FOR SALE* ✨");
  lines.push(line);
  lines.push(`🏡 *${l.title}*`);
  if (l.location) lines.push(`📍 ${l.location}`);
  if (l.price) lines.push(`💰 *${l.price}*${l.pricePerSqft ? `  _(${inr(l.pricePerSqft)}/sq.ft)_` : ""}`);
  if (l.type) lines.push(`🏷️ ${l.type}`);
  const bits = detailBits(l).filter((b) => b !== l.type);
  if (bits.length) lines.push(`📐 ${bits.join("  •  ")}`);
  const hl = freshHighlights(l).slice(0, 4);
  if (hl.length) lines.push("", "⭐ *Why you'll like it*", ...hl.map((t) => `✅ ${t}`));
  if (l.refId) lines.push("", `🆔 Ref: *${l.refId}*`);
  lines.push(line);
  const photos = l.images?.length > 1 ? `all ${l.images.length} photos` : "photos";
  lines.push(`👉 *Full details & ${photos}:*`, shareLink(l.id));
  lines.push("", "🏘️ *See all our properties (gallery):*", galleryLink());
  lines.push(line);
  lines.push(`📞 *${APP_NAME}*`, `WhatsApp: ${prettyPhone(ADMIN_WHATSAPP_NUMBER)}`, `_${TAGLINE}_`);
  return lines.join("\n");
}

// ---------------------------------------------------------------- the card

async function loadImage(url) {
  // fetch → blob keeps the canvas untainted (Cloudinary allows cross-origin reads)
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error("image");
  const blob = await res.blob();
  if (window.createImageBitmap) return createImageBitmap(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(blob);
  });
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

/** Draws the 1080×1350 share card and returns it as a PNG Blob. */
export async function makeShareCard(l) {
  try {
    await document.fonts?.load?.("700 56px Fraunces");
    await document.fonts?.load?.("600 30px 'Work Sans'");
  } catch {
    // fonts are optional: the fallbacks below look fine too
  }
  const W = 1080;
  const H = 1350;
  const PHOTO_H = 800;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // background
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);

  // photo (cover-fit), or a navy gradient if it can't be loaded
  let drew = false;
  if (l.images?.[0]) {
    try {
      const img = await loadImage(optimizedImageUrl(l.images[0], 1400));
      const iw = img.width;
      const ih = img.height;
      const s = Math.max(W / iw, PHOTO_H / ih);
      const dw = iw * s;
      const dh = ih * s;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, PHOTO_H);
      ctx.clip();
      ctx.drawImage(img, (W - dw) / 2, (PHOTO_H - dh) / 2, dw, dh);
      ctx.restore();
      drew = true;
    } catch {
      drew = false;
    }
  }
  if (!drew) {
    const g = ctx.createLinearGradient(0, 0, W, PHOTO_H);
    g.addColorStop(0, "#2D4373");
    g.addColorStop(1, "#111B33");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, PHOTO_H);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.font = "700 150px Fraunces, Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("MCM", W / 2, PHOTO_H / 2 + 50);
    ctx.textAlign = "left";
  }

  // soft shading so text on the photo is always readable
  const top = ctx.createLinearGradient(0, 0, 0, 220);
  top.addColorStop(0, "rgba(10,17,36,0.62)");
  top.addColorStop(1, "rgba(10,17,36,0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 220);
  const bottom = ctx.createLinearGradient(0, PHOTO_H - 260, 0, PHOTO_H);
  bottom.addColorStop(0, "rgba(10,17,36,0)");
  bottom.addColorStop(1, "rgba(10,17,36,0.72)");
  ctx.fillStyle = bottom;
  ctx.fillRect(0, PHOTO_H - 260, W, 260);

  // brand tag (top-left)
  ctx.font = "700 30px 'Work Sans', Arial, sans-serif";
  const brand = APP_NAME.toUpperCase();
  const bw = ctx.measureText(brand).width + 56;
  ctx.fillStyle = "rgba(250,246,239,0.94)";
  rr(ctx, 40, 40, bw, 62, 31);
  ctx.fill();
  ctx.fillStyle = NAVY;
  ctx.textBaseline = "middle";
  ctx.fillText(brand, 68, 72);

  // status / type badge (top-right)
  const badge = l.sold ? "SOLD OUT" : l.type ? l.type.split(" / ")[0].toUpperCase() : "";
  if (badge) {
    ctx.font = "700 28px 'Work Sans', Arial, sans-serif";
    const w = ctx.measureText(badge).width + 52;
    ctx.fillStyle = l.sold ? "#B94A3D" : GOLD;
    rr(ctx, W - 40 - w, 42, w, 58, 29);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.fillText(badge, W - 40 - w + 26, 72);
  }

  // price on the photo
  if (l.price) {
    ctx.textBaseline = "alphabetic";
    ctx.font = "700 76px Fraunces, Georgia, serif";
    let price = l.price;
    while (ctx.measureText(price).width > W - 120 && price.length > 6) price = price.slice(0, -1);
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 18;
    ctx.fillText(price, 56, PHOTO_H - 56);
    ctx.shadowBlur = 0;
    ctx.fillStyle = GOLD;
    ctx.fillRect(56, PHOTO_H - 40, 96, 6);
  }

  // details panel
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = NAVY;
  ctx.font = "700 56px Fraunces, Georgia, serif";
  const titleLines = wrap(ctx, l.title, W - 112, 2);
  let y = PHOTO_H + 84;
  for (const line of titleLines) {
    ctx.fillText(line, 56, y);
    y += 64;
  }

  if (l.location) {
    ctx.fillStyle = "rgba(27,42,74,0.72)";
    ctx.font = "600 34px 'Work Sans', Arial, sans-serif";
    const loc = wrap(ctx, `📍 ${l.location}`, W - 112, 1)[0];
    ctx.fillText(loc, 56, y + 6);
    y += 56;
  }

  // spec chips
  const bits = detailBits(l).slice(0, 3);
  let cx = 56;
  const chipY = y + 14;
  ctx.font = "600 30px 'Work Sans', Arial, sans-serif";
  for (const b of bits) {
    const w = ctx.measureText(b).width + 44;
    if (cx + w > W - 56) break;
    ctx.fillStyle = "#F0EAD9";
    rr(ctx, cx, chipY, w, 58, 29);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.fillText(b, cx + 22, chipY + 39);
    cx += w + 14;
  }

  // highlight ticks
  const hl = freshHighlights(l).slice(0, 2);
  let hy = chipY + 58 + 52;
  ctx.font = "600 30px 'Work Sans', Arial, sans-serif";
  for (const t of hl) {
    if (hy > H - 150) break; // keep clear of the footer
    ctx.fillStyle = "#1F6F5C";
    ctx.beginPath();
    ctx.arc(72, hy - 10, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(65, hy - 10);
    ctx.lineTo(70, hy - 4);
    ctx.lineTo(80, hy - 17);
    ctx.stroke();
    ctx.fillStyle = "rgba(27,42,74,0.85)";
    ctx.fillText(wrap(ctx, t, W - 190, 1)[0], 104, hy);
    hy += 46;
  }

  // footer bar
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, H - 128, W, 128);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, H - 128, W, 5);
  ctx.fillStyle = "#fff";
  ctx.font = "700 32px 'Work Sans', Arial, sans-serif";
  ctx.fillText("Interested? WhatsApp us", 56, H - 72);
  ctx.fillStyle = GOLD;
  ctx.font = "700 36px 'Work Sans', Arial, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(prettyPhone(ADMIN_WHATSAPP_NUMBER), W - 56, H - 72);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = "600 24px 'Work Sans', Arial, sans-serif";
  const host = window.location.host.replace(/^www\./, "");
  ctx.fillText(wrap(ctx, `More properties → ${host}/gallery`, W - 300, 1)[0], 56, H - 28);
  if (l.refId) {
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(`Ref ${l.refId}`, W - 56, H - 28);
    ctx.textAlign = "left";
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("card"))), "image/png");
  });
}

// ---------------------------------------------------------------- sharing

// Cards are made once per property and kept, so the share sheet opens at once
// (phones only allow it right after the tap, so a slow photo download could block it).
const cardCache = new Map();
function cardFor(l) {
  const key = `${l.id}|${l.images?.[0] || ""}|${l.price}|${l.title}|${l.sold}`;
  if (!cardCache.has(key)) {
    const p = makeShareCard(l)
      .then((blob) => new File([blob], `${(l.refId || l.title || "property").replace(/[^\w-]+/g, "-")}.png`, { type: "image/png" }))
      .catch(() => {
        cardCache.delete(key);
        return null;
      });
    cardCache.set(key, p);
  }
  return cardCache.get(key);
}

const asListing = (x) => (x && x.images && x.priceNum !== undefined ? x : normalize(x));

/** Starts making the photo card in the background (call when a property is on screen). */
export function prepareShare(listing) {
  try {
    if (listing?.id) cardFor(asListing(listing));
  } catch {
    // only a head start: sharing still works without it
  }
}

/**
 * Shares a listing. Accepts the normalized listing (or a raw property row).
 * Returns "shared" | "copied" | "opened" | "cancelled".
 */
// Step 2 of a phone share: a small pop-up that sends the details right after the photo.
// (Phones only open the share sheet straight after a tap, so this needs its own button.)
function showDetailsStep(l, caption) {
  document.getElementById("mcm-share-step2")?.remove();
  const wrap = document.createElement("div");
  wrap.id = "mcm-share-step2";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-label", "Send the property details");
  wrap.style.cssText =
    "position:fixed;inset:0;z-index:9999;display:flex;align-items:flex-end;justify-content:center;" +
    "background:rgba(10,17,36,0.45);font-family:'Work Sans',Arial,sans-serif;animation:mcmFade .2s ease";
  const safe = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  wrap.innerHTML = `
    <style>@keyframes mcmFade{from{opacity:0}}@keyframes mcmUp{from{transform:translateY(40px);opacity:0}}</style>
    <div style="width:100%;max-width:460px;background:${CREAM};border-radius:28px 28px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -18px 40px -20px rgba(10,17,36,.6);animation:mcmUp .25s ease">
      <div style="display:flex;align-items:center;gap:10px">
        <span style="width:34px;height:34px;border-radius:50%;background:#1F6F5C;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800">✓</span>
        <div>
          <div style="font-weight:800;color:${NAVY};font-size:16px">Photo sent</div>
          <div style="color:rgba(27,42,74,.6);font-size:13px">Now send the details and links to the same chat</div>
        </div>
      </div>
      <div style="margin-top:14px;max-height:120px;overflow:hidden;border-radius:16px;background:#fff;border:1px solid rgba(27,42,74,.08);padding:12px 14px;font-size:12.5px;line-height:1.45;color:rgba(27,42,74,.75);white-space:pre-line;-webkit-mask-image:linear-gradient(#000 70%,transparent)">${safe(caption)}</div>
      <button type="button" data-act="send" style="margin-top:14px;width:100%;height:54px;border:0;border-radius:18px;background:#25D366;color:#fff;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 12px 24px -12px rgba(37,211,102,.9)">
        <span style="font-size:18px">💬</span> Send details on WhatsApp
      </button>
      <button type="button" data-act="close" style="margin-top:8px;width:100%;height:44px;border:0;background:transparent;color:rgba(27,42,74,.55);font-weight:700;font-size:14px">Done</button>
    </div>`;
  const close = () => wrap.remove();
  wrap.addEventListener("click", async (e) => {
    const act = e.target.closest?.("[data-act]")?.getAttribute("data-act");
    if (e.target === wrap || act === "close") return close();
    if (act !== "send") return;
    try {
      if (navigator.share) {
        await navigator.share({ text: caption });
        close();
        return;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return; // keep the pop-up so they can try again
    }
    window.open(whatsappLink("", caption), "_blank", "noopener");
    close();
  });
  document.body.appendChild(wrap);
  wrap.querySelector('[data-act="send"]').focus();
}

export async function shareProperty(listing) {
  const l = asListing(listing);
  const caption = shareCaption(l);

  // Phone: 1) the PHOTO CARD goes first, on its own
  //        2) a pop-up then sends the details + links as the next message.
  const file = await cardFor(l);

  // also on the clipboard, in case they'd rather paste it as the photo's caption
  navigator.clipboard?.writeText(caption).catch(() => {});

  try {
    if (navigator.share) {
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: l.title });
        showDetailsStep(l, caption);
        return "shared";
      }
      await navigator.share({ title: l.title, text: caption });
      return "shared";
    }
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled";
    // anything else: fall through to the desktop route
  }

  // Desktop: save the card, copy the caption, open WhatsApp with the text
  try {
    if (file) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    await navigator.clipboard?.writeText(caption);
  } catch {
    // clipboard or download blocked: WhatsApp still gets the text below
  }
  window.open(whatsappLink("", caption), "_blank", "noopener");
  return file ? "opened" : "copied";
}
