// Voice notes for /buyerr.
// A clip is recorded in the browser, kept on this phone (IndexedDB) straight
// away, then uploaded to Cloudinary so it plays on every device. The buyer
// note stores a small list: [{ id, at, dur, url }] — url is "" until uploaded.
import { CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET } from "./config";

export const MAX_SECONDS = 180;

export function parseVoice(v) {
  if (Array.isArray(v)) return v;
  try {
    const list = JSON.parse(v || "[]");
    return Array.isArray(list) ? list.filter((c) => c && c.id) : [];
  } catch {
    return [];
  }
}
export const stringifyVoice = (list) => (list.length ? JSON.stringify(list) : "");

export const fmtDur = (s) => {
  const t = Math.max(0, Math.round(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

// ---------------------------------------------------------------- local store
const DB = "mcm_voice";
const STORE = "clips";
function openDb() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("no indexedDB"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result);
    t.onerror = () => reject(t.error);
  });
}
export const saveClip = (id, blob) => tx("readwrite", (s) => s.put(blob, id)).catch(() => {});
export const getClip = (id) => tx("readonly", (s) => s.get(id)).catch(() => null);
export const dropClip = (id) => tx("readwrite", (s) => s.delete(id)).catch(() => {});

// ---------------------------------------------------------------- recording
export function pickMime() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return "";
}
export const canRecord = () => typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

// ---------------------------------------------------------------- upload
/** Uploads a clip; returns a link that plays on every phone (mp3). */
export async function uploadClip(blob, id) {
  const fd = new FormData();
  const ext = ((blob.type.match(/audio\/(\w+)/) || [])[1] || "webm").replace("mp4", "m4a");
  fd.append("file", blob, `${id}.${ext}`);
  fd.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  fd.append("folder", "middle-class-mediator/voice-notes");
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) throw new Error(data.error?.message || "Voice upload failed");
  // Cloudinary converts on the fly when the extension is .mp3 — plays on iPhone and Android alike
  return data.secure_url.replace(/\.[a-z0-9]+$/i, ".mp3");
}

const inFlight = new Set();
/**
 * Uploads every clip that is still only on this phone and writes the links
 * back into its buyer note. Safe to call often.
 */
export async function syncVoice(notes, update) {
  for (const n of notes) {
    const list = parseVoice(n.voiceNotes);
    const pending = list.filter((c) => !c.url && !inFlight.has(c.id));
    if (!pending.length) continue;
    for (const c of pending) {
      inFlight.add(c.id);
      try {
        const blob = await getClip(c.id);
        if (!blob) continue; // recorded on another phone: nothing to send from here
        c.url = await uploadClip(blob, c.id);
      } catch {
        // offline or upload refused: try again next time
      } finally {
        inFlight.delete(c.id);
      }
    }
    if (pending.some((c) => c.url)) {
      const fresh = parseVoice(n.voiceNotes).map((c) => pending.find((p) => p.id === c.id && p.url) || c);
      update(n.id, { voiceNotes: stringifyVoice(fresh) });
    }
  }
}
