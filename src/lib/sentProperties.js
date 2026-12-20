// Which properties were already sent to which buyer (kept on this phone).
const SENT_KEY = "mcm_buyerr_sent";
export function readSent() {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
export function markSent(noteId, propId) {
  const all = readSent();
  all[noteId] = { ...(all[noteId] || {}), [propId]: Date.now() };
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify(all));
  } catch {
    // storage blocked: sending still works
  }
  return all;
}

