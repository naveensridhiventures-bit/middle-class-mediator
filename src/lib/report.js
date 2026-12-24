// Builds a polished, branded PDF report for a set of CRM leads (name,
// contact details, priority, follow-up date, and the full dated remarks
// history) using jsPDF + jspdf-autotable, then triggers a download.

// jsPDF is large, so it is loaded only when a PDF is actually requested.
async function loadPdf() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  return { jsPDF, autoTable };
}
import { whatsappLink } from "./whatsapp";
import { ADMIN_WHATSAPP_NUMBER } from "./config";

const GOLD = [200, 155, 60];
const PAPER = [250, 246, 239];

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const bigint = parseInt(clean, 16);
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
}

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  return d.toLocaleString(undefined, {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function parseRemarksLog(lead) {
  let log = [];
  if (lead.remarksLog) {
    try {
      const parsed = JSON.parse(lead.remarksLog);
      if (Array.isArray(parsed)) log = parsed;
    } catch {
      // fall through to legacy handling below
    }
  }
  if (log.length === 0 && lead.remarks) {
    log = [{ text: lead.remarks, at: lead.timestamp, by: "" }];
  }
  return [...log].sort((a, b) => new Date(b.at) - new Date(a.at));
}

function parseVisitLog(lead) {
  if (!lead.visitLog) return [];
  try {
    const parsed = JSON.parse(lead.visitLog);
    if (!Array.isArray(parsed)) return [];
    return [...parsed].sort((a, b) => new Date(b.at) - new Date(a.at));
  } catch {
    return [];
  }
}

function parseCustomFields(lead) {
  if (!lead.customFields) return {};
  try {
    const parsed = JSON.parse(lead.customFields);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parsePhotos(lead) {
  if (!lead.photos) return [];
  try {
    const parsed = JSON.parse(lead.photos);
    return Array.isArray(parsed) ? parsed.filter(Boolean).slice(0, 4) : [];
  } catch {
    return [];
  }
}

// Turns an internal field name like "galleryId" into "Gallery ID" for
// display — jsPDF's core fonts can only render plain Latin text reliably,
// so keep this ASCII-only too.
// jsPDF's core fonts can't render ₹ (or emoji/stars — see other fixes in
// this file); swap it for plain "Rs." wherever price text might appear.
function pdfSafe(text) {
  if (text === null || text === undefined) return text;
  return String(text).replace(/₹/g, "Rs. ").replace(/\s+/g, " ").trim();
}

function prettifyKey(key) {
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ");
  return spaced
    .split(" ")
    .map((w) => (w.toLowerCase() === "id" ? "ID" : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

// Prefers a manually pasted Google Maps link; then exact GPS coordinates
// from the most recent site visit; then a text-based map search on the
// address, then the general area.
function buildMapUrl(lead, visitLog) {
  if (lead.mapLink && /^https?:\/\//i.test(lead.mapLink.trim())) return lead.mapLink.trim();
  const withCoords = visitLog.find((v) => v.lat && v.lng);
  if (withCoords) return `https://www.google.com/maps?q=${withCoords.lat},${withCoords.lng}`;
  const withAddress = visitLog.find((v) => v.address);
  const query = lead.exactAddress || withAddress?.address || lead.propertyLocation || lead.area;
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

// Status colors are now assigned by position within whatever pipeline the
// role uses (passed in as `statuses`), since each role has its own custom
// stage names rather than one shared New/Contacted/Closed set.
const STATUS_PALETTE = [
  [200, 155, 60],
  [14, 165, 233],
  [139, 92, 246],
  [16, 185, 129],
  [181, 83, 60],
  [148, 163, 184],
];

function getStatusColor(status, statuses) {
  const idx = statuses ? statuses.indexOf(status) : -1;
  return STATUS_PALETTE[idx >= 0 ? idx % STATUS_PALETTE.length : STATUS_PALETTE.length - 1];
}

// Best-effort image fetch → data URL, for embedding lead photos. Never
// throws — a failed/blocked image just means the report skips it.
async function toDataUrl(url) {
  try {
    const res = await fetch(url, { mode: "cors" });
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- brochure
// A customer-facing brochure: navy + gold brand header, cover photo, quick
// highlight tiles, a two-column details grid, the seller's remark as a clean
// bullet list, and a call-to-action card with WhatsApp button + QR code.
// Uses embedded Poppins so ₹ and punctuation print properly.

const NAVY = [27, 42, 74];
const NAVY_2 = [45, 67, 115];
const INK = [38, 40, 52];
const MUTED = [110, 114, 128];
const CREAM = [250, 246, 239];
const LINE = [234, 227, 214];
const WA_GREEN = [37, 211, 102];
const F = "Poppins";

// Keeps only characters the embedded font can draw (drops emoji etc.).
const PDF_CHARS = /[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018-\u201D\u2022\u2026\u20B9\u00D7\u2192]/g;
const clean = (t) => String(t ?? "").replace(PDF_CHARS, "").replace(/\s+/g, " ").trim();
const EMOJI = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D|\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*/gu;

/** Seller's remark → bullet items (emoji and new lines start a new point). */
function remarkItems(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .replace(EMOJI, "\n")
    .split(/\n+|\s+[•●▪]\s+/)
    .map((t) => clean(t).replace(/^[-–—*•:,.\s]+/, ""))
    .filter((t) => t.length > 1);
}

const indian = (n) => Number(n).toLocaleString("en-IN");
function niceValue(label, v) {
  const raw = clean(v);
  const digits = raw.replace(/[,\s]/g, "");
  if (/^\d{4,}$/.test(digits)) {
    if (/price|amount|cost|budget|rent/i.test(label)) return `₹${indian(digits)}`;
    return indian(digits);
  }
  return raw;
}
const niceLabel = (l) => clean(prettifyKey(l).replace(/\(\s*₹?\s*\)/, "").replace(/\s{2,}/g, " "));

/** Loads a photo and returns a JPEG data URL cropped to fill w×h (no stretching), with rounded corners. */
function coverPhoto(url, w, h, radius = 0, scale = 2, smartFit = true) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = Math.round(w * scale);
        c.height = Math.round(h * scale);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        const r = radius * scale;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.arcTo(c.width, 0, c.width, c.height, r);
        ctx.arcTo(c.width, c.height, 0, c.height, r);
        ctx.arcTo(0, c.height, 0, 0, r);
        ctx.arcTo(0, 0, c.width, 0, r);
        ctx.closePath();
        ctx.clip();
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        const kCover = Math.max(c.width / iw, c.height / ih);
        // A photo of a very different shape (a poster, a plan, a tall phone shot) is shown
        // whole on a soft blurred copy of itself, so nothing important is cut off.
        const mismatch = smartFit && Math.abs(Math.log(iw / ih / (c.width / c.height))) > 0.28;
        if (mismatch) {
          ctx.save();
          ctx.filter = `blur(${Math.round(18 * scale)}px) brightness(0.92)`;
          ctx.drawImage(img, (c.width - iw * kCover) / 2 - 20, (c.height - ih * kCover) / 2 - 20, iw * kCover + 40, ih * kCover + 40);
          ctx.restore();
          const kFit = Math.min(c.width / iw, c.height / ih);
          ctx.drawImage(img, (c.width - iw * kFit) / 2, (c.height - ih * kFit) / 2, iw * kFit, ih * kFit);
        } else {
          ctx.drawImage(img, (c.width - iw * kCover) / 2, (c.height - ih * kCover) / 2, iw * kCover, ih * kCover);
        }
        resolve(c.toDataURL("image/jpeg", 0.86));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function withFonts(doc) {
  const f = await import("./pdfFonts");
  doc.addFileToVFS("Poppins-Regular.ttf", f.POPPINS_REGULAR);
  doc.addFont("Poppins-Regular.ttf", F, "normal");
  doc.addFileToVFS("Poppins-Medium.ttf", f.POPPINS_MEDIUM);
  doc.addFont("Poppins-Medium.ttf", F, "medium");
  doc.addFileToVFS("Poppins-Bold.ttf", f.POPPINS_BOLD);
  doc.addFont("Poppins-Bold.ttf", F, "bold");
}

export async function downloadBrochure(property, opts = {}) {
  const [{ jsPDF, autoTable }, QR, cld] = await Promise.all([loadPdf(), import("qrcode"), import("./cloudinary")]);
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  await withFonts(doc);
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const CW = W - M * 2;
  const FOOT = 46;
  let y = 0;

  const font = (style, size, color = INK) => {
    doc.setFont(F, style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const ensure = (h) => {
    if (y + h > H - FOOT - 10) {
      doc.addPage();
      miniHeader();
      y = 64;
    }
  };
  function miniHeader() {
    doc.setFillColor(...NAVY);
    doc.rect(0, 0, W, 34, "F");
    doc.setFillColor(...GOLD);
    doc.rect(0, 34, W, 2, "F");
    font("bold", 9.5, [255, 255, 255]);
    doc.text("MIDDLE CLASS MEDIATOR", M, 22);
    font("normal", 8.5, [230, 196, 122]);
    doc.text(clean(property.title).slice(0, 70), W - M, 22, { align: "right" });
  }
  function sectionTitle(t) {
    ensure(34);
    font("bold", 13, NAVY);
    doc.text(t, M, y);
    doc.setFillColor(...GOLD);
    doc.rect(M, y + 6, 28, 2.4, "F");
    y += 22;
  }

  const contactDigits = String(ADMIN_WHATSAPP_NUMBER).replace(/\D/g, "");
  const phonePretty = contactDigits.length === 12 ? `+${contactDigits.slice(0, 2)} ${contactDigits.slice(2, 7)} ${contactDigits.slice(7)}` : `+${contactDigits}`;
  const onlineUrl = opts.galleryId ? `${window.location.origin}/p/${encodeURIComponent(opts.galleryId)}` : `${window.location.origin}/gallery`;
  const waUrl = whatsappLink(
    ADMIN_WHATSAPP_NUMBER,
    `Hi, I'm interested in this property: ${property.title || ""}${property.location ? ` (${property.location})` : ""} — ${property.price || ""}${property.refId ? `\n\nProperty ref: ${property.refId}` : ""}\n\nCan you share more details?`
  );

  // ---- photos (cropped to fit, never stretched)
  let images = [];
  try {
    const parsed = JSON.parse(property.images || "[]");
    if (Array.isArray(parsed)) images = parsed.filter(Boolean);
  } catch {
    // no photos
  }
  if (!images.length && property.imageUrl) images = [property.imageUrl];
  const sized = (u) => {
    try {
      return cld.optimizedImageUrl(u, 1400) || u;
    } catch {
      return u;
    }
  };
  const HERO_H = 250;
  const THUMB_H = 92;
  const thumbsWanted = Math.min(3, Math.max(0, images.length - 1));
  const thumbW = thumbsWanted ? (CW - 8 * (thumbsWanted - 1)) / thumbsWanted : 0;
  const [hero, ...thumbs] = await Promise.all([
    images[0] ? coverPhoto(sized(images[0]), CW, HERO_H, 10) : null,
    ...images.slice(1, 1 + thumbsWanted).map((u) => coverPhoto(sized(u), thumbW, THUMB_H, 7, 2, false)),
  ]);
  const qr = await QR.toDataURL(onlineUrl, { margin: 1, width: 360, color: { dark: "#1B2A4A", light: "#FFFFFF" } }).catch(() => null);

  // ---- header band
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 70, "F");
  doc.setFillColor(...NAVY_2);
  doc.circle(W - 30, -10, 90, "F");
  doc.setFillColor(...NAVY);
  doc.circle(W - 30, -10, 62, "F");
  doc.setFillColor(...GOLD);
  doc.rect(0, 70, W, 3, "F");
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1.4);
  doc.circle(M + 17, 35, 17, "S");
  font("bold", 10, [230, 196, 122]);
  doc.text("MCM", M + 17, 38.5, { align: "center" });
  font("bold", 14, [255, 255, 255]);
  doc.text("MIDDLE CLASS MEDIATOR", M + 44, 32);
  font("normal", 8.5, [230, 196, 122]);
  doc.text("Trusted Deals • Prime Locations • Smooth Negotiation", M + 44, 47);
  font("medium", 8, [200, 208, 224]);
  doc.text("PROPERTY BROCHURE", W - M, 32, { align: "right" });
  font("normal", 8, [200, 208, 224]);
  doc.text(new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }), W - M, 46, { align: "right" });
  y = 100;

  // ---- title + price card
  const priceW = 168;
  const leftW = CW - priceW - 16;
  const tag = [clean(property.type), clean(property.description)].filter(Boolean).join("  •  ").toUpperCase();
  if (tag) {
    font("bold", 7.5, [255, 255, 255]);
    const tw = Math.min(doc.getTextWidth(tag) + 18, leftW);
    doc.setFillColor(...GOLD);
    doc.roundedRect(M, y - 10, tw, 17, 8.5, 8.5, "F");
    doc.text(tag, M + 9, y + 1.5, { maxWidth: leftW - 18 });
    y += 24;
  }
  font("bold", 20, NAVY);
  const titleLines = doc.splitTextToSize(clean(property.title) || "Property", leftW).slice(0, 3);
  doc.text(titleLines, M, y + 8, { lineHeightFactor: 1.15 });
  let ty = y + 8 + titleLines.length * 23;
  if (property.location) {
    doc.setFillColor(...GOLD);
    doc.circle(M + 4, ty - 4, 3.2, "F");
    font("medium", 10.5, MUTED);
    doc.text(clean(property.location), M + 13, ty);
    ty += 8;
  }
  // price card (right)
  const pcY = y - (tag ? 24 : 0) - 10;
  const pcH = 74;
  doc.setFillColor(...CREAM);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1);
  doc.roundedRect(W - M - priceW, pcY, priceW, pcH, 10, 10, "FD");
  font("bold", 7.5, [168, 120, 42]);
  doc.text("PRICE", W - M - priceW + 14, pcY + 18);
  font("bold", property.price && clean(property.price).length > 13 ? 15 : 18, NAVY);
  doc.text(clean(property.price) || "On request", W - M - priceW + 14, pcY + 40, { maxWidth: priceW - 24 });
  if (property.sqft && Number(property.sqft) > 0) {
    font("normal", 8.5, MUTED);
    doc.text(`${indian(property.sqft)} sq.ft`, W - M - priceW + 14, pcY + 58);
  }
  if (property.refId) {
    font("normal", 7.5, MUTED);
    doc.text(`Ref ${clean(property.refId)}`, W - 14 - M, pcY + 58, { align: "right" });
  }
  y = Math.max(ty, pcY + pcH) + 16;

  // ---- photos
  if (hero) {
    doc.addImage(hero, "JPEG", M, y, CW, HERO_H, undefined, "FAST");
    y += HERO_H + 8;
  }
  const goodThumbs = thumbs.filter(Boolean);
  if (goodThumbs.length) {
    const tw = (CW - 8 * (goodThumbs.length - 1)) / goodThumbs.length;
    goodThumbs.forEach((d, i) => doc.addImage(d, "JPEG", M + i * (tw + 8), y, tw, THUMB_H, undefined, "FAST"));
    if (images.length > 1 + goodThumbs.length) {
      const x = M + (goodThumbs.length - 1) * (tw + 8);
      doc.setFillColor(...NAVY);
      doc.roundedRect(x + tw - 74, y + THUMB_H - 26, 66, 18, 9, 9, "F");
      font("medium", 8, [255, 255, 255]);
      doc.text(`+${images.length - 1 - goodThumbs.length} more`, x + tw - 41, y + THUMB_H - 14, { align: "center" });
    }
    y += THUMB_H + 8;
  }
  y += 12;

  // ---- attributes
  let attributes = {};
  try {
    const parsed = JSON.parse(property.attributes || "{}");
    if (parsed && typeof parsed === "object") attributes = parsed;
  } catch {
    // none
  }
  const attr = Object.entries(attributes)
    .filter(([, v]) => clean(v))
    .map(([k, v]) => [niceLabel(k), niceValue(k, v)]);
  const find = (re) => attr.find(([k]) => re.test(k));

  // highlight tiles
  const tiles = [];
  if (property.sqft && Number(property.sqft) > 0) tiles.push(["SIZE", `${indian(property.sqft)} sq.ft`]);
  [
    [/facing/i, "FACING"],
    [/building type|floors?/i, "BUILDING"],
    [/road width/i, "ROAD", (v) => `${v} ft road`],
    [/patta|approval$/i, "APPROVAL"],
    [/age/i, "AGE"],
    [/land area/i, "LAND", (v) => `${v} sq.ft`],
  ].forEach(([re, label, fmt]) => {
    const hit = find(re);
    if (hit && tiles.length < 4 && !tiles.some((t) => t[0] === label)) tiles.push([label, fmt ? fmt(hit[1]) : hit[1]]);
  });
  if (tiles.length) {
    ensure(62);
    const gap = 10;
    const tw = (CW - gap * (tiles.length - 1)) / tiles.length;
    tiles.forEach(([l, v], i) => {
      const x = M + i * (tw + gap);
      doc.setFillColor(...CREAM);
      doc.roundedRect(x, y, tw, 52, 9, 9, "F");
      doc.setFillColor(...GOLD);
      doc.roundedRect(x, y, 4, 52, 2, 2, "F");
      font("bold", 7.2, [168, 120, 42]);
      doc.text(l, x + 14, y + 18);
      font("bold", 12, NAVY);
      doc.text(doc.splitTextToSize(v, tw - 22)[0], x + 14, y + 38);
    });
    y += 52 + 26;
  }

  // details grid (two pairs per row)
  if (attr.length) {
    sectionTitle("Property details");
    const rows = [];
    for (let i = 0; i < attr.length; i += 2) rows.push([attr[i][0], attr[i][1], attr[i + 1]?.[0] || "", attr[i + 1]?.[1] || ""]);
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M, top: 60, bottom: FOOT + 14 },
      theme: "plain",
      body: rows,
      styles: { font: F, fontStyle: "normal", fontSize: 10, cellPadding: { top: 8, bottom: 8, left: 10, right: 8 }, textColor: INK, valign: "middle", lineColor: LINE, lineWidth: { bottom: 0.6 } },
      columnStyles: {
        0: { textColor: MUTED, fontSize: 8.8, cellWidth: CW * 0.2 },
        1: { fontStyle: "medium", cellWidth: CW * 0.3 },
        2: { textColor: MUTED, fontSize: 8.8, cellWidth: CW * 0.2 },
        3: { fontStyle: "medium", cellWidth: CW * 0.3 },
      },
      didParseCell: (d) => {
        if (d.row.index % 2 === 0) d.cell.styles.fillColor = CREAM;
      },
      willDrawPage: (d) => {
        if (d.pageNumber > 1) miniHeader();
      },
    });
    y = doc.lastAutoTable.finalY + 28;
  }

  // ---- seller's remark: clear bullet points, plain upright text
  const items = remarkItems(property.sellerNote);
  if (items.length) {
    const BOX_PAD = 18;
    const textW = CW - BOX_PAD * 2 - 14;
    const LH = 15.5;
    const laid = items.map((t) => {
      const m = t.match(/^([A-Za-z][A-Za-z0-9 /&().'-]{1,26}):\s*(.+)$/);
      font("normal", 10.5);
      if (m) {
        font("bold", 10.5);
        const lw = doc.getTextWidth(`${m[1]}: `);
        font("normal", 10.5);
        const first = doc.splitTextToSize(m[2], textW - lw);
        const firstLine = first[0];
        const rest = first.length > 1 ? doc.splitTextToSize(m[2].slice(firstLine.length).trim(), textW) : [];
        return { label: `${m[1]}: `, lw, lines: [firstLine, ...rest] };
      }
      return { label: "", lw: 0, lines: doc.splitTextToSize(t, textW) };
    });
    sectionTitle("About this property");
    // split into page-sized boxes so a long remark flows onto the next page cleanly
    const chunks = [];
    let cur = [];
    let curH = BOX_PAD * 2 - 4;
    let room = H - FOOT - 10 - y;
    laid.forEach((it) => {
      const ih = it.lines.length * LH + 6;
      if (curH + ih > room && cur.length) {
        chunks.push({ list: cur, h: curH });
        cur = [];
        curH = BOX_PAD * 2 - 4;
        room = H - FOOT - 10 - 64;
      }
      cur.push(it);
      curH += ih;
    });
    if (cur.length) chunks.push({ list: cur, h: curH });
    chunks.forEach((ch, ci) => {
      if (ci > 0) {
        doc.addPage();
        miniHeader();
        y = 64;
      }
      const top = y;
      doc.setFillColor(...CREAM);
      doc.roundedRect(M, top, CW, ch.h, 10, 10, "F");
      doc.setFillColor(...GOLD);
      doc.rect(M, top + 8, 3.5, ch.h - 16, "F");
      y = top + BOX_PAD - 4;
      ch.list.forEach((it) => {
        doc.setFillColor(...GOLD);
        doc.circle(M + BOX_PAD + 3, y + 7.5, 2.6, "F");
        const tx = M + BOX_PAD + 14;
        it.lines.forEach((ln, li) => {
          const by = y + 11 + li * LH;
          if (li === 0 && it.label) {
            font("bold", 10.5, NAVY);
            doc.text(it.label, tx, by);
            font("normal", 10.5, INK);
            doc.text(ln, tx + it.lw, by);
          } else {
            font("normal", 10.5, INK);
            doc.text(ln, tx, by);
          }
        });
        y += it.lines.length * LH + 6;
      });
      y = top + ch.h;
    });
    y += 16;
  }

  // ---- call-to-action card
  const CTA_H = 128;
  ensure(CTA_H);
  doc.setFillColor(...NAVY);
  doc.roundedRect(M, y, CW, CTA_H, 14, 14, "F");
  doc.setFillColor(...GOLD);
  doc.roundedRect(M, y, CW, 4, 2, 2, "F");
  const qrS = 96;
  if (qr) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(W - M - qrS - 16, y + 16, qrS, qrS, 8, 8, "F");
    doc.addImage(qr, "PNG", W - M - qrS - 10, y + 22, qrS - 12, qrS - 12);
    doc.link(W - M - qrS - 16, y + 16, qrS, qrS, { url: onlineUrl });
  }
  const cx = M + 22;
  font("bold", 16, [255, 255, 255]);
  doc.text("Interested? Let's talk today.", cx, y + 34);
  font("normal", 9.5, [200, 208, 224]);
  doc.text(`Call or WhatsApp ${phonePretty}${qr ? "  •  Scan the code for all photos" : ""}`, cx, y + 52);
  const bw = 170;
  doc.setFillColor(...WA_GREEN);
  doc.roundedRect(cx, y + 70, bw, 36, 18, 18, "F");
  font("bold", 11, [255, 255, 255]);
  doc.text("Chat on WhatsApp", cx + bw / 2, y + 92, { align: "center" });
  doc.link(cx, y + 70, bw, 36, { url: waUrl });
  const bw2 = 150;
  doc.setDrawColor(230, 196, 122);
  doc.setLineWidth(1.2);
  doc.roundedRect(cx + bw + 12, y + 70, bw2, 36, 18, 18, "S");
  font("bold", 10.5, [230, 196, 122]);
  doc.text("View photos online", cx + bw + 12 + bw2 / 2, y + 92, { align: "center" });
  doc.link(cx + bw + 12, y + 70, bw2, 36, { url: onlineUrl });
  y += CTA_H;

  // ---- footer on every page
  const pages = doc.getNumberOfPages();
  for (let pg = 1; pg <= pages; pg++) {
    doc.setPage(pg);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.8);
    doc.line(M, H - 34, W - M, H - 34);
    font("bold", 8, NAVY);
    doc.text("Middle Class Mediator", M, H - 20);
    font("normal", 8, MUTED);
    doc.text(`  •  ${phonePretty}  •  ${window.location.host.replace(/^www\./, "")}`, M + doc.getTextWidth("Middle Class Mediator") + 2, H - 20);
    doc.text(`Page ${pg} of ${pages}`, W - M, H - 20, { align: "right" });
  }

  const safeTitle = (property.title || "property").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
  doc.save(`${safeTitle}-brochure.pdf`);
}

export async function downloadReport({ roleLabel, accent, fields, leads, filterLabel, statuses }) {
  const { jsPDF, autoTable } = await loadPdf();
  const [r, g, b] = hexToRgb(accent);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const generatedAt = new Date().toLocaleString();

  const counts = leads.reduce((acc, l) => {
    const s = l.status || "New";
    acc[s] = (acc[s] || 0) + 1;
    return acc;
  }, {});

  function drawBanner() {
    // Role-colored banner with a subtle depth overlay and a gold accent stripe
    doc.setFillColor(r, g, b);
    doc.rect(0, 0, pageWidth, 96, "F");
    doc.setFillColor(0, 0, 0);
    doc.setGState(new doc.GState({ opacity: 0.12 }));
    doc.rect(0, 60, pageWidth, 36, "F");
    doc.setGState(new doc.GState({ opacity: 1 }));
    doc.setFillColor(...GOLD);
    doc.rect(0, 96, pageWidth, 2.5, "F");

    // Circular MCM badge
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(1.1);
    doc.circle(margin + 15, 32, 15, "S");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text("MCM", margin + 15, 35, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(255, 255, 255);
    doc.text(`${roleLabel} CRM Report`, margin + 40, 28);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(
      `${filterLabel || "All leads"}  ·  ${leads.length} lead${leads.length === 1 ? "" : "s"}  ·  Generated ${generatedAt}`,
      margin + 40,
      44
    );

    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text("MIDDLE CLASS MEDIATOR  ·  CONFIDENTIAL CRM REPORT", margin + 40, 58);

    // Status summary pills
    let px = margin;
    const py = 72;
    doc.setFontSize(7.5);
    Object.entries(counts).forEach(([status, count]) => {
      const label = `${status}: ${count}`;
      const w = doc.getTextWidth(label) + 14;
      doc.setFillColor(255, 255, 255);
      doc.setGState(new doc.GState({ opacity: 0.18 }));
      doc.roundedRect(px, py, w, 16, 8, 8, "F");
      doc.setGState(new doc.GState({ opacity: 1 }));
      doc.setFont("helvetica", "bold");
      doc.setTextColor(255, 255, 255);
      doc.text(label, px + w / 2, py + 11, { align: "center" });
      px += w + 6;
    });

    doc.setTextColor(20, 20, 30);
  }

  function drawFooter(pageNum, totalPages) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(150, 150, 160);
    doc.text("Middle Class Mediator", margin, pageHeight - 20);
    doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - margin, pageHeight - 20, { align: "right" });
    doc.setDrawColor(230, 225, 215);
    doc.setLineWidth(0.5);
    doc.line(margin, pageHeight - 28, pageWidth - margin, pageHeight - 28);
  }

  drawBanner();
  let y = 128;

  if (leads.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(120, 120, 130);
    doc.text("No leads in this view.", margin, y);
  }

  for (const lead of leads) {
    const visitLog = parseVisitLog(lead);
    const photoUrls = parsePhotos(lead).length ? parsePhotos(lead) : (visitLog.find((v) => v.photoUrl)?.photoUrl ? [visitLog.find((v) => v.photoUrl).photoUrl] : []);
    const photoDatas = [];
    for (const url of photoUrls) {
      const d = await toDataUrl(url);
      if (d) photoDatas.push(d);
    }
    const hasPhotos = photoDatas.length > 0;
    const thumbSize = 62;
    const photoRowH = hasPhotos ? thumbSize + 12 : 0;

    // Rough space check before starting a new lead card
    if (y > pageHeight - 190 - photoRowH) {
      doc.addPage();
      drawBanner();
      y = 128;
    }

    const cardTop = y;
    const status = lead.status || "New";
    const sColor = getStatusColor(status, statuses);
    const priority = Math.max(0, Math.min(5, Number(lead.priority) || 0));

    // Card background + left accent bar
    doc.setFillColor(...PAPER);
    doc.roundedRect(margin, cardTop, pageWidth - margin * 2, 34, 6, 6, "F");
    doc.setFillColor(r, g, b);
    doc.rect(margin, cardTop, 4, 34, "F");

    const textX = margin + 14;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(20, 20, 30);
    doc.text(pdfSafe(lead.name) || "(no name)", textX, cardTop + 16);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(110, 110, 120);
    doc.text(`#${lead.id}`, textX, cardTop + 28);

    // Status pill
    const statusLabel = status;
    doc.setFontSize(8);
    const pillW = doc.getTextWidth(statusLabel) + 16;
    const pillX = pageWidth - margin - pillW - 70;
    doc.setFillColor(...sColor);
    doc.roundedRect(pillX, cardTop + 8, pillW, 15, 7.5, 7.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setTextColor(255, 255, 255);
    doc.text(statusLabel, pillX + pillW / 2, cardTop + 18, { align: "center" });

    // Priority — drawn as filled/outline circle pips, not star glyphs (jsPDF's
    // core fonts can't render ★/☆ or emoji reliably; vector shapes always work)
    const pipR = 3;
    const pipGap = 9;
    let pipX = pageWidth - margin - pipR - (5 - 1) * pipGap;
    for (let i = 0; i < 5; i++) {
      if (i < priority) {
        doc.setFillColor(...GOLD);
        doc.circle(pipX, cardTop + 16, pipR, "F");
      } else {
        doc.setDrawColor(210, 205, 195);
        doc.setLineWidth(0.7);
        doc.circle(pipX, cardTop + 16, pipR, "S");
      }
      pipX += pipGap;
    }

    y = cardTop + 34 + 10;

    // Clickable owner phone (→ WhatsApp) and map location links
    if (lead.phone) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(r, g, b);
      const phoneLabel = `${lead.phone} — Message on WhatsApp`;
      doc.textWithLink(phoneLabel, textX, y, { url: whatsappLink(lead.phone, `Hi ${lead.name || ""}, following up on your property`) });
      const phoneW = doc.getTextWidth(phoneLabel);
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(0.6);
      doc.line(textX, y + 2, textX + phoneW, y + 2);
    }

    const mapUrl = buildMapUrl(lead, visitLog);
    if (mapUrl) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(r, g, b);
      const mapLabel = "View exact location on map";
      const mapX = pageWidth - margin - doc.getTextWidth(mapLabel);
      doc.textWithLink(mapLabel, mapX, y, { url: mapUrl });
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(0.6);
      doc.line(mapX, y + 2, mapX + doc.getTextWidth(mapLabel), y + 2);
    }

    if (lead.phone || mapUrl) y += 16;

    // Photo strip (up to 4)
    if (hasPhotos) {
      let px = textX;
      photoDatas.forEach((d) => {
        try {
          doc.setDrawColor(230, 225, 215);
          doc.setLineWidth(0.5);
          doc.roundedRect(px, y, thumbSize, thumbSize, 4, 4, "S");
          doc.addImage(d, "JPEG", px + 1, y + 1, thumbSize - 2, thumbSize - 2, undefined, "FAST");
        } catch {
          // unsupported image format — skip silently, rest of the report still renders
        }
        px += thumbSize + 8;
      });
      y += thumbSize + 12;
    }

    const detailRows = fields
      .filter(([key]) => lead[key])
      .map(([key, label]) => [label, pdfSafe(lead[key])]);
    if (lead.area) detailRows.push(["Area / locality", pdfSafe(lead.area)]);
    const visitAddress = visitLog.find((v) => v.address)?.address;
    const exactAddress = lead.exactAddress || visitAddress;
    const alreadyShownAsLocation = fields.some(([key]) => key === "propertyLocation") && lead.propertyLocation === exactAddress;
    if (exactAddress && !alreadyShownAsLocation) detailRows.push(["Exact address", pdfSafe(exactAddress)]);
    if (lead.budgetValue) detailRows.push(["Budget (Rs.)", Number(lead.budgetValue).toLocaleString()]);
    if (lead.sqft) detailRows.push(["Size (sqft)", Number(lead.sqft).toLocaleString()]);
    if (lead.followUpDate) detailRows.push(["Next follow-up", formatDate(lead.followUpDate)]);
    Object.entries(parseCustomFields(lead)).forEach(([key, value]) => {
      if (key === "galleryId") return; // internal linkage, not useful in a lead report
      if (value) detailRows.push([prettifyKey(key), pdfSafe(value)]);
    });

    if (detailRows.length) {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        theme: "plain",
        styles: { fontSize: 9, cellPadding: { top: 2, bottom: 2, left: 4, right: 4 }, textColor: [30, 30, 40] },
        columnStyles: {
          0: { fontStyle: "bold", textColor: [110, 110, 120], cellWidth: 130 },
        },
        body: detailRows,
      });
      y = doc.lastAutoTable.finalY + 8;
    }

    const remarksLog = parseRemarksLog(lead);
    const remarkRows = remarksLog.length
      ? remarksLog.map((rm) => [formatDateTime(rm.at), pdfSafe(rm.by) || "—", pdfSafe(rm.text)])
      : [["—", "—", "No remarks logged yet."]];

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, top: 130 },
      head: [["Date & time", "By", "Remark"]],
      body: remarkRows,
      theme: "striped",
      styles: { fontSize: 8.5, cellPadding: 5, textColor: [30, 30, 40] },
      alternateRowStyles: { fillColor: [250, 246, 239] },
      headStyles: { fillColor: [r, g, b], textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8 },
      columnStyles: {
        0: { cellWidth: 95 },
        1: { cellWidth: 70 },
      },
      didDrawPage: () => {
        drawBanner();
      },
    });
    y = doc.lastAutoTable.finalY + 24;

    // Divider between lead cards
    doc.setDrawColor(230, 225, 215);
    doc.setLineWidth(0.5);
    doc.line(margin, y - 12, pageWidth - margin, y - 12);
  }

  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    drawFooter(i, totalPages);
  }

  const dateStr = new Date().toISOString().slice(0, 10);
  const safeFilter = (filterLabel || "all").toLowerCase().replace(/\s+/g, "-");
  doc.save(`${roleLabel.toLowerCase()}-crm-report-${safeFilter}-${dateStr}.pdf`);
}
