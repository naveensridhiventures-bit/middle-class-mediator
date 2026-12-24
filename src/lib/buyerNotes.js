import { useCallback, useEffect, useRef, useState } from "react";
import { adminAddBuyerNote, adminDeleteBuyerNote, adminListBuyerNotes, adminTransferBuyerNote, adminUpdateBuyerNote } from "./api";
import { regionOf } from "./insights";

// Buyer notes for the hidden /buyerr page.
// Saved on the phone FIRST (instant, works with no signal), then synced to the
// "BuyerNotes" sheet in the background once the admin password is known.
//
// A note: { id, createdAt, project, name, phone, location, propertyType, budget, grade,
//           purpose, loan, timeline, notes, status:"active"|"transferred",
//           remoteId, transferredId, op:null|"create"|"update"|"delete",
//           transferPending, rev }

const KEY = "mcm_buyerr_v1";
export const GRADES = ["Excellent", "Good", "Normal"];
const FIELDS = ["project", "name", "phone", "location", "propertyType", "budget", "grade", "purpose", "loan", "timeline", "notes", "voiceNotes"];

const mem = { list: [] };
let memOnly = false;

function readAll() {
  if (memOnly) return mem.list;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    memOnly = true;
    return mem.list;
  }
}

function writeAll(list) {
  mem.list = list;
  if (memOnly) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    memOnly = true; // storage blocked or full: keep working in memory
  }
}

export const newId = () => `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const isAuthError = (e) => /wrong password/i.test(e?.message || "");

function patchNote(id, fn) {
  const list = readAll();
  const i = list.findIndex((n) => n.id === id);
  if (i === -1) return null;
  const next = fn({ ...list[i] });
  const copy = list.slice();
  if (next === null) copy.splice(i, 1);
  else copy[i] = next;
  writeAll(copy);
  return next;
}

const fieldsOf = (n) => Object.fromEntries(FIELDS.map((k) => [k, n[k] || ""]));

/** Sends every waiting change to the sheet, oldest first. Stops at the first network problem. */
async function pushChanges(password) {
  const waiting = readAll()
    .filter((n) => n.op || n.transferPending)
    .sort((a, b) => a.createdAt - b.createdAt);
  for (const n of waiting) {
    try {
      if (n.op === "delete") {
        if (n.remoteId) await adminDeleteBuyerNote(password, n.remoteId);
        patchNote(n.id, () => null);
        continue;
      }
      let remoteId = n.remoteId;
      if (n.op === "create") {
        const res = await adminAddBuyerNote(password, { clientId: n.id, ...fieldsOf(n) });
        remoteId = res.id;
        const cur = readAll().find((x) => x.id === n.id);
        if (!cur || cur.op === "delete") {
          await adminDeleteBuyerNote(password, remoteId); // deleted while uploading
          patchNote(n.id, () => null);
          continue;
        }
        patchNote(n.id, (c) => ({ ...c, remoteId, op: c.rev !== n.rev ? "update" : null }));
      } else if (n.op === "update") {
        if (remoteId) await adminUpdateBuyerNote(password, remoteId, fieldsOf(n));
        patchNote(n.id, (c) => ({ ...c, op: c.rev !== n.rev ? "update" : null }));
      }
      const latest = readAll().find((x) => x.id === n.id);
      if (latest?.transferPending && (remoteId || latest.remoteId) && latest.op !== "update") {
        const res = await adminTransferBuyerNote(password, remoteId || latest.remoteId, regionOf(latest.location) || "No Specific Preference");
        patchNote(n.id, (c) => ({ ...c, transferPending: false, status: "transferred", transferredId: res.buyerId }));
      }
    } catch (e) {
      return isAuthError(e) ? "auth" : "network";
    }
  }
  return "";
}

/** Brings in notes saved on other devices, and changes (like "transferred") made there. */
async function pullRemote(password) {
  let rows;
  try {
    rows = await adminListBuyerNotes(password);
  } catch (e) {
    return isAuthError(e) ? "auth" : "network";
  }
  const local = readAll();
  const byId = new Map(local.map((n) => [n.id, n]));
  const remoteIds = new Set();
  const next = local.slice();
  for (const r of rows) {
    const id = String(r.clientId || r.id);
    remoteIds.add(id);
    const fields = {
      // older Apps Script versions have no "project" column: keep what the phone has
      ...(r.project !== undefined ? { project: String(r.project || "") } : {}),
      // a sheet without the "voiceNotes" column: keep the clips this phone has
      ...(r.voiceNotes !== undefined ? { voiceNotes: String(r.voiceNotes || "") } : {}),
      name: String(r.name || ""), phone: String(r.phone || ""), location: String(r.location || ""),
      propertyType: String(r.propertyType || ""), budget: String(r.budget || ""),
      grade: GRADES.includes(r.grade) ? r.grade : "Normal", purpose: String(r.purpose || ""),
      loan: String(r.loan || ""), timeline: String(r.timeline || ""), notes: String(r.notes || ""),
      status: r.status === "transferred" ? "transferred" : "active",
      transferredId: String(r.transferredId || ""),
    };
    const mine = byId.get(id);
    if (!mine) {
      next.push({ id, createdAt: Date.parse(r.timestamp) || Date.now(), ...fields, remoteId: String(r.id), op: null, transferPending: false, rev: 0 });
    } else if (!mine.op && !mine.transferPending) {
      const i = next.findIndex((x) => x.id === id);
      next[i] = { ...mine, ...fields, remoteId: String(r.id) };
    }
  }
  // deleted from another device
  const kept = next.map((n) => (n.project === undefined ? { ...n, project: "" } : n)).filter((n) => !(n.remoteId && !n.op && !n.transferPending && !remoteIds.has(n.id)));
  writeAll(kept);
  return "";
}

/** All the state for the /buyerr page. */
export default function useBuyerNotes(password) {
  const [notes, setNotes] = useState(() => readAll());
  const [sync, setSync] = useState("idle"); // idle | syncing | offline | auth
  const busy = useRef(false);
  const again = useRef(false);
  const passRef = useRef(password);
  useEffect(() => {
    passRef.current = password;
  }, [password]);

  const reload = useCallback(() => setNotes(readAll().filter((n) => n.op !== "delete")), []);

  const runSync = useCallback(async () => {
    const pw = passRef.current;
    if (!pw) {
      setSync("auth");
      return;
    }
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    setSync("syncing");
    try {
      let err = await pushChanges(pw);
      if (!err) err = await pullRemote(pw);
      setSync(err === "auth" ? "auth" : err ? "offline" : "idle");
    } finally {
      busy.current = false;
      reload();
      if (again.current) {
        again.current = false;
        runSync();
      }
    }
  }, [reload]);

  useEffect(() => {
    runSync();
    const t = setInterval(runSync, 25000);
    const on = () => runSync();
    window.addEventListener("online", on);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", on);
    };
  }, [runSync, password]);

  const add = useCallback((data) => {
    const n = { id: newId(), createdAt: Date.now(), ...Object.fromEntries(FIELDS.map((k) => [k, ""])), ...data, status: "active", remoteId: "", transferredId: "", op: "create", transferPending: false, rev: 1 };
    writeAll([n, ...readAll()]);
    reload();
    runSync();
    return n;
  }, [reload, runSync]);

  const update = useCallback((id, data) => {
    patchNote(id, (n) => ({ ...n, ...data, rev: (n.rev || 0) + 1, op: n.op === "create" ? "create" : "update" }));
    reload();
    runSync();
  }, [reload, runSync]);

  const remove = useCallback((id) => {
    const n = readAll().find((x) => x.id === id);
    if (!n) return;
    if (!n.remoteId && n.op === "create") patchNote(id, () => null); // never reached the sheet
    else patchNote(id, (c) => ({ ...c, op: "delete" }));
    reload();
    runSync();
  }, [reload, runSync]);

  const transfer = useCallback((id) => {
    patchNote(id, (n) => ({ ...n, status: "transferred", transferPending: true }));
    reload();
    runSync();
  }, [reload, runSync]);

  /** Renames a project heading: every buyer under it moves to the new name. */
  const renameProject = useCallback((from, to) => {
    const list = readAll().map((n) => (n.op !== "delete" && (n.project || "") === from
      ? { ...n, project: to, rev: (n.rev || 0) + 1, op: n.op === "create" ? "create" : "update" }
      : n));
    writeAll(list);
    reload();
    runSync();
  }, [reload, runSync]);

  return { notes, sync, add, update, remove, transfer, renameProject, syncNow: runSync };
}
