import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Phone as PhoneIcon, MessageCircle, Pencil, Trash2, Check, Search, Star, ThumbsUp, UserRound, MapPin,
  Plus, X, Cloud, CloudOff, Loader2, Lock, ChevronDown, LayoutDashboard, Wallet, NotebookPen,
  FolderOpen, FolderPlus, Building2, Inbox, ChevronsDownUp, ChevronsUpDown, Home, Copy, MoreVertical, ClipboardList,
} from "lucide-react";
import BrandHeader from "../components/wizard/BrandHeader";
import BudgetRange from "../components/common/BudgetRange";
import useBuyerNotes, { GRADES } from "../lib/buyerNotes";
import { adminLogin } from "../lib/api";
import { isValidPhone } from "../lib/validate";
import { whatsappLink, callLink } from "../lib/whatsapp";
import { parseRange, fmtShort } from "../lib/budget";
import SendPropertySheet from "../components/buyerr/SendPropertySheet";
import { readSent } from "../lib/sentProperties";
import { splitTypes, toggleType } from "../lib/propertyTypes";
import { VoiceRecorder } from "../components/buyerr/Voice";
import PasteRequirement from "../components/buyerr/PasteRequirement";
import { syncVoice } from "../lib/voiceNotes";

const PW_KEY = "mcm_quick_pw"; // shared with /quick: sign in once, both pages sync

const TYPES = [
  ["Plot / Land", "Land / Plot"],
  ["Home / Independent House", "House"],
  ["Apartment / Flat", "Flat"],
  ["Villa", "Villa"],
  ["Shop / Retail", "Shop"],
  ["Office / Commercial Space", "Office"],
  ["Hotel", "Hotel"],
  ["Restaurant", "Restaurant"],
  ["Saloon", "Saloon"],
];
const shortOne = (t) => (TYPES.find(([v]) => v === t) || [t, t])[1];
const shortType = (t) => splitTypes(t).map(shortOne).join(", ");

const AREAS = ["Ambattur", "Avadi", "Anna Nagar", "Porur", "Tambaram", "Velachery", "OMR", "Poonamallee", "Madhavaram", "Perambur", "Guindy", "Chromepet"];
const PURPOSE = ["Own Use", "Investment"];
const LOAN = ["Loan needed", "No loan"];
const TIMELINE = ["Immediately", "Within 1 Month", "Within 3 Months", "Just Exploring"];

const GRADE_META = {
  Excellent: { icon: Star, color: "#1F6F5C", soft: "#E3F1EC", label: "Excellent customer" },
  Good: { icon: ThumbsUp, color: "#B8861F", soft: "#F8EDD2", label: "Good customer" },
  Normal: { icon: UserRound, color: "#3F5F8F", soft: "#E6ECF5", label: "Normal customer" },
};

// Project headings (Rukmani project, Kanmani project …). Buyers carry the project
// name; headings with no buyers yet are remembered on this phone.
const PROJ_KEY = "mcm_buyerr_projects";
const OPEN_KEY = "mcm_buyerr_closed";
const NO_PROJECT = "";
const PROJECT_COLORS = [
  ["#1B2A4A", "#2D4373"],
  ["#1F6F5C", "#2E8C74"],
  ["#8A5A12", "#B8861F"],
  ["#6B3F7A", "#8C5A9E"],
  ["#3F5F8F", "#5A7DB3"],
  ["#9A4A3D", "#B96A5A"],
];
function colorFor(name) {
  if (!name) return ["#5B6578", "#7A8496"];
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PROJECT_COLORS[h % PROJECT_COLORS.length];
}
function loadJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function saveJson(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // storage blocked: still works for this visit
  }
}
const sameName = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

/** Wraps the searched text in a soft gold highlight. */
function Hi({ text, q }) {
  const t = String(text || "");
  if (!q) return t;
  const i = t.toLowerCase().indexOf(q);
  if (i === -1) return t;
  return (
    <>
      {t.slice(0, i)}
      <mark className="bg-[#F6DE9E] text-inherit rounded px-0.5">{t.slice(i, i + q.length)}</mark>
      {t.slice(i + q.length)}
    </>
  );
}

const empty = { voiceNotes: "", project: "", name: "", phone: "", location: "", propertyType: "", budget: "", grade: "Good", purpose: "", loan: "", timeline: "", notes: "" };

function readPw() {
  try {
    return localStorage.getItem(PW_KEY) || sessionStorage.getItem("mcm_admin_pw") || "";
  } catch {
    return "";
  }
}

const inputCls =
  "w-full rounded-2xl border border-ink/10 bg-white h-[3.3rem] px-4 text-[16px] text-ink placeholder:text-ink/35 outline-none transition " +
  "focus:border-[#C89B3C] focus:shadow-[0_0_0_4px_rgba(200,155,60,0.16)]";

function Chip({ on, onClick, children, color = "#1B2A4A" }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rip shrink-0 h-10 px-4 rounded-full text-[13.5px] font-semibold border transition active:scale-95 ${on ? "text-white border-transparent shadow-sm" : "bg-white border-ink/12 text-ink/70 hover:border-ink/30"}`}
      style={on ? { backgroundColor: color } : undefined}
    >
      {children}
    </button>
  );
}

function Label({ children, hint }) {
  return (
    <p className="font-display font-bold text-ink text-[15px] mb-2 mt-5 first:mt-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      {children}
      {hint && <span className="font-body font-medium text-[12px] text-ink/40 leading-tight">{hint}</span>}
    </p>
  );
}

function AuthBox({ onAuthed }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await adminLogin(pw);
      try {
        sessionStorage.setItem("mcm_admin_pw", pw);
        localStorage.setItem(PW_KEY, pw);
      } catch {
        // storage blocked: works for this visit
      }
      onAuthed(pw);
    } catch (ex) {
      setErr(/wrong password/i.test(ex.message) ? "Wrong password." : "Couldn't check it. Are you online?");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="rounded-3xl bg-[#F6EEDB] ring-1 ring-[#C99A4A]/40 p-4">
      <p className="font-display font-bold text-[1.02rem] text-ink flex items-center gap-2"><Lock size={16} className="text-[#A8782A]" /> Turn on syncing (one time)</p>
      <p className="text-[13.5px] text-ink/60 mt-1">You can save buyers right now. They upload to your sheet and appear on your other devices once you enter the admin password.</p>
      <div className="mt-3 flex gap-2.5">
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Admin password" aria-label="Admin password" autoComplete="current-password" className="flex-1 min-w-0 h-12 rounded-2xl border border-ink/12 bg-white px-4 text-[15px] outline-none focus:border-[#C99A4A]" />
        <button type="submit" disabled={busy || !pw} className="rip h-12 px-5 rounded-2xl bg-ink text-white text-[14px] font-bold disabled:opacity-40 active:scale-95 transition">{busy ? "Checking" : "Connect"}</button>
      </div>
      {err && <p className="text-[13px] text-coral mt-2">{err}</p>}
    </form>
  );
}

function SyncBadge({ sync, onClick }) {
  const map = {
    idle: [Cloud, "Synced", "text-[#8FD9BE]"],
    syncing: [Loader2, "Syncing", "text-white/70"],
    offline: [CloudOff, "Offline: saved on this phone", "text-[#F2C46D]"],
    auth: [Lock, "Not synced yet", "text-[#F2C46D]"],
  };
  const [Icon, text, cls] = map[sync] || map.idle;
  return (
    <button type="button" onClick={onClick} className={`flex items-center gap-1.5 text-[12px] font-semibold ${cls}`}>
      <Icon size={14} className={sync === "syncing" ? "animate-spin" : ""} /> {text}
    </button>
  );
}

function useIsPhone() {
  const q = "(max-width: 639px)";
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setPhone(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
}

/** Professional dropdown: pick a project heading, search, or create a new one.
 *  On phones it opens as a full-screen sheet with a big Create button. */
function ProjectPicker({ value, projects, counts = {}, onChange, onNewProject }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  const search = useRef(null);
  const phone = useIsPhone();

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!phone && box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    if (!phone) setTimeout(() => search.current?.focus(), 20);
    const prev = document.body.style.overflow;
    if (phone) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.body.style.overflow = prev;
    };
  }, [open, phone]);

  const term = q.trim();
  const shown = projects.filter((p) => !term || p.toLowerCase().includes(term.toLowerCase()));
  const exact = projects.find((p) => sameName(p, term));
  const canCreate = term && !exact;
  // options in keyboard order: No project, matches, create
  const opts = [...(term ? [] : [{ kind: "none" }]), ...shown.map((p) => ({ kind: "p", name: p })), ...(canCreate ? [{ kind: "new", name: term }] : [])];

  function choose(o) {
    if (!o) return;
    if (o.kind === "none") onChange(NO_PROJECT);
    else if (o.kind === "p") onChange(o.name);
    else {
      onNewProject(o.name);
      onChange(o.name);
    }
    setOpen(false);
    setQ("");
  }
  function onKey(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => Math.min(opts.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(opts[hi] || opts[0]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const [c1, c2] = colorFor(value);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Project"
        className={`w-full h-[3.6rem] rounded-2xl bg-white border-2 px-3 flex items-center gap-3 text-left transition ${open ? "border-[#C89B3C] shadow-[0_0_0_4px_rgba(200,155,60,0.14)]" : "border-ink/10 hover:border-ink/25"}`}
      >
        <span className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-white" style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}>
          {value ? <Building2 size={17} /> : <Inbox size={17} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-ink/40 leading-none">Project</span>
          <span className={`block truncate text-[15.5px] font-semibold mt-1 leading-none ${value ? "text-ink" : "text-ink/55"}`}>{value || "No project"}</span>
        </span>
        {value && counts[value] > 0 && <span className="shrink-0 rounded-full bg-ink/5 px-2.5 h-6 inline-flex items-center text-[12px] font-bold text-ink/55">{counts[value]} buyers</span>}
        <ChevronDown size={19} className={`shrink-0 text-ink/45 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && !phone && (
        <div className="absolute z-30 left-0 right-0 mt-2 rounded-2xl bg-white ring-1 ring-ink/10 shadow-[0_24px_50px_-18px_rgba(17,27,51,0.45)] overflow-hidden">
          <div className="p-2.5 border-b border-ink/[0.06]">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/35 pointer-events-none" />
              <input
                ref={search}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setHi(0);
                }}
                onKeyDown={onKey}
                placeholder="Search or type a new project name…"
                aria-label="Search or create project"
                className="w-full h-11 rounded-xl bg-[#F6F3EE] pl-9 pr-3 text-[14.5px] outline-none focus:bg-white focus:ring-2 focus:ring-[#C89B3C]/40"
              />
            </div>
          </div>
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1.5">
            {opts.map((o, i) => {
              const selected = o.kind === "none" ? !value : o.kind === "p" && sameName(value, o.name);
              const [a, b] = colorFor(o.kind === "none" ? "" : o.name);
              return (
                <li key={`${o.kind}-${o.name || ""}`} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onMouseEnter={() => setHi(i)}
                    onClick={() => choose(o)}
                    className={`w-full px-3 py-2.5 flex items-center gap-3 text-left transition-colors ${hi === i ? "bg-[#FBF5E8]" : ""}`}
                  >
                    {o.kind === "new" ? (
                      <span className="shrink-0 w-8 h-8 rounded-lg border-2 border-dashed border-[#C89B3C] text-[#8A5A12] flex items-center justify-center"><FolderPlus size={15} /></span>
                    ) : (
                      <span className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-white" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
                        {o.kind === "none" ? <Inbox size={15} /> : <Building2 size={15} />}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      {o.kind === "new" ? (
                        <span className="block text-[14.5px] font-bold text-[#8A5A12] truncate">Create “{o.name}”</span>
                      ) : (
                        <span className="block text-[14.5px] font-semibold text-ink truncate">{o.kind === "none" ? "No project" : <Hi text={o.name} q={term.toLowerCase()} />}</span>
                      )}
                      <span className="block text-[12px] text-ink/45 font-medium">
                        {o.kind === "new" ? "New project heading" : o.kind === "none" ? "Keep this buyer without a heading" : `${counts[o.name] || 0} buyer${counts[o.name] === 1 ? "" : "s"}`}
                      </span>
                    </span>
                    {selected && <Check size={18} className="shrink-0 text-[#1F6F5C]" strokeWidth={2.6} />}
                  </button>
                </li>
              );
            })}
            {opts.length === 0 && <li className="px-4 py-5 text-center text-[13.5px] text-ink/50">No projects yet. Type a name above to create one.</li>}
          </ul>
          {!term && (
            <button
              type="button"
              onClick={() => search.current?.focus()}
              className="w-full h-12 border-t border-ink/[0.06] flex items-center justify-center gap-2 text-[14px] font-bold text-[#8A5A12] bg-[#FBF5E8] hover:bg-[#F7EBD2] transition"
            >
              <FolderPlus size={16} /> Create new project
            </button>
          )}
        </div>
      )}
      {open && phone && (
        <div className="fixed inset-0 z-[70] bg-ink-dark/55 backdrop-blur-[2px] flex flex-col" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Choose project">
          <div className="bg-white rounded-b-[1.8rem] shadow-[0_24px_50px_-18px_rgba(17,27,51,0.6)] max-h-[88vh] flex flex-col" style={{ paddingTop: "env(safe-area-inset-top)" }} onClick={(e) => e.stopPropagation()}>
            <div className="px-4 pt-4 pb-1 flex items-center justify-between">
              <p className="font-display font-bold text-[1.2rem] text-ink">Choose project</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="w-10 h-10 rounded-full bg-ink/[0.06] flex items-center justify-center text-ink/60"><X size={18} /></button>
            </div>
            <div className="px-4 pb-3 pt-2 flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/35 pointer-events-none" />
                <input
                  ref={search}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setHi(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      choose(canCreate ? { kind: "new", name: term } : opts[0]);
                    }
                  }}
                  enterKeyHint="done"
                  placeholder="Search or new project name"
                  aria-label="Search or create project"
                  className="w-full h-12 rounded-2xl bg-[#F6F3EE] pl-10 pr-3 text-[16px] outline-none focus:bg-white focus:ring-2 focus:ring-[#C89B3C]/50"
                />
              </div>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => choose({ kind: "new", name: term })}
                  className="shrink-0 h-12 px-4 rounded-2xl text-white font-bold text-[14px] inline-flex items-center gap-1.5 active:scale-95 transition"
                  style={{ background: "linear-gradient(110deg,#A8782A,#C89B3C)" }}
                >
                  <Plus size={17} /> Create
                </button>
              )}
            </div>
            {!term && (
              <button
                type="button"
                onClick={() => search.current?.focus()}
                className="mx-4 mb-3 h-12 rounded-2xl border-2 border-dashed border-[#C89B3C]/60 bg-[#FBF5E8] text-[#8A5A12] font-bold text-[14.5px] flex items-center justify-center gap-2 active:scale-[0.98] transition"
              >
                <FolderPlus size={17} /> New project — type the name above
              </button>
            )}
            <ul role="listbox" className="flex-1 overflow-y-auto border-t border-ink/[0.06] pb-3">
              {opts.filter((o) => o.kind !== "new").map((o) => {
                const selected = o.kind === "none" ? !value : sameName(value, o.name);
                const [a, b] = colorFor(o.kind === "none" ? "" : o.name);
                return (
                  <li key={`${o.kind}-${o.name || ""}`} role="option" aria-selected={selected}>
                    <button type="button" onClick={() => choose(o)} className={`w-full px-4 py-3 flex items-center gap-3 text-left active:bg-[#FBF5E8] ${selected ? "bg-[#FBF5E8]" : ""}`}>
                      <span className="shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-white" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
                        {o.kind === "none" ? <Inbox size={17} /> : <Building2 size={17} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15.5px] font-semibold text-ink truncate">{o.kind === "none" ? "No project" : <Hi text={o.name} q={term.toLowerCase()} />}</span>
                        <span className="block text-[12.5px] text-ink/45 font-medium">{o.kind === "none" ? "Without a heading" : `${counts[o.name] || 0} buyer${counts[o.name] === 1 ? "" : "s"}`}</span>
                      </span>
                      {selected && <Check size={20} className="shrink-0 text-[#1F6F5C]" strokeWidth={2.6} />}
                    </button>
                  </li>
                );
              })}
              {term && !shown.length && <li className="px-4 py-5 text-center text-[13.5px] text-ink/50">No project called “{term}”. Tap <b>Create</b> to add it.</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

function BuyerForm({ initial, onSave, onCancel, recentAreas, projects, projectCounts, defaultProject, onNewProject }) {
  const [f, setF] = useState(initial || { ...empty, project: defaultProject || "" });
  const [more, setMore] = useState(!!(initial && (initial.purpose || initial.loan || initial.timeline)));
  const [msg, setMsg] = useState("");
  const nameRef = useRef(null);
  const editing = !!initial;
  const set = (k, v) => {
    setF((p) => ({ ...p, [k]: v }));
    setMsg("");
  };

  function save(andSend = false) {
    if (!f.name.trim() && !isValidPhone(f.phone)) {
      setMsg("Add a name or a 10-digit number.");
      nameRef.current?.focus();
      return;
    }
    if (f.phone && !isValidPhone(f.phone)) {
      setMsg("Enter all 10 digits of the number.");
      return;
    }
    onSave({ ...f, project: (f.project || "").trim(), name: f.name.trim(), location: f.location.trim(), notes: f.notes.trim() }, andSend);
    if (!editing) {
      setF({ ...empty, project: f.project });
      setMore(false);
      nameRef.current?.focus();
    }
  }

  const areaChips = [...new Set([...recentAreas, ...AREAS])].slice(0, 10);
  const allAreas = useMemo(() => [...new Set([...recentAreas, ...AREAS])], [recentAreas]);

  return (
    <div className="rounded-[1.75rem] bg-surface ring-1 ring-ink/[0.07] shadow-[0_18px_40px_-28px_rgba(17,27,51,0.45)] p-5 sm:p-6" style={{ "--accent": "#C89B3C" }}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-[1.25rem] text-ink flex items-center gap-2 min-w-0">
          {editing ? <Pencil size={18} className="text-[#A8782A] shrink-0" /> : <Plus size={20} className="text-[#A8782A] shrink-0" />}
          <span className="truncate">{editing ? "Edit buyer" : f.project ? `Add to ${f.project}` : "Add a buyer"}</span>
        </h2>
        {onCancel && (
          <button type="button" onClick={onCancel} aria-label="Cancel" className="w-9 h-9 rounded-full bg-ink/5 flex items-center justify-center text-ink/60 hover:bg-ink/10">
            <X size={18} />
          </button>
        )}
      </div>

      <Label hint="which heading this buyer goes under">Project</Label>
      <ProjectPicker value={f.project} projects={projects} counts={projectCounts} onChange={(v) => set("project", v)} onNewProject={onNewProject} />
      <div className="h-4" />
      <PasteRequirement
        value={f.notes}
        onChange={(v) => set("notes", v)}
        form={f}
        areas={allAreas}
        onFill={(patch) => {
          setF((prev) => ({ ...prev, ...patch }));
          if (patch.purpose || patch.loan || patch.timeline) setMore(true);
        }}
      />
      <div className="h-4" />

      <div className="grid sm:grid-cols-2 gap-3">
        <input ref={nameRef} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Buyer name" aria-label="Buyer name" autoComplete="off" className={inputCls} />
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-bold text-ink/50 pr-3 border-r border-ink/10 pointer-events-none">+91</span>
          <input
            value={f.phone}
            onChange={(e) => {
              let d = e.target.value.replace(/\D/g, "");
              if (d.length > 10) d = d.slice(-10);
              set("phone", d);
            }}
            inputMode="numeric"
            placeholder="Mobile number"
            aria-label="Mobile number"
            className={`${inputCls} pl-[4.3rem]`}
          />
          {isValidPhone(f.phone) && <Check size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#1F6F5C]" />}
        </div>
      </div>

      <Label hint="what the buyer told you">Voice note</Label>
      <VoiceRecorder value={f.voiceNotes} onChange={(v) => set("voiceNotes", v)} />

      <Label hint="where they want to buy">Looking in</Label>
      <div className="relative">
        <MapPin size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none" />
        <input value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="Area / location" aria-label="Location they are looking for" className={`${inputCls} pl-11`} />
      </div>
      <div className="mt-2.5 flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {areaChips.map((a) => (
          <Chip key={a} on={f.location.trim().toLowerCase() === a.toLowerCase()} onClick={() => set("location", a)}>{a}</Chip>
        ))}
      </div>

      <Label hint="pick one or more">Property</Label>
      <div className="flex flex-wrap gap-2">
        {TYPES.map(([v, l]) => (
          <Chip key={v} on={splitTypes(f.propertyType).includes(v)} onClick={() => set("propertyType", toggleType(f.propertyType, v))}>{l}</Chip>
        ))}
      </div>

      <div className="mt-5">
        <BudgetRange label="Budget" value={f.budget} onChange={(v) => set("budget", v)} />
      </div>

      <Label>Customer remark</Label>
      <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Customer remark">
        {GRADES.map((g) => {
          const m = GRADE_META[g];
          const on = f.grade === g;
          const Icon = m.icon;
          return (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set("grade", g)}
              className="rip rounded-2xl border-2 py-3 px-1 flex flex-col items-center gap-1 transition active:scale-95"
              style={on ? { backgroundColor: m.soft, borderColor: m.color, color: m.color } : { backgroundColor: "#fff", borderColor: "rgba(27,42,74,0.1)", color: "rgba(27,42,74,0.55)" }}
            >
              <Icon size={22} fill={on && g === "Excellent" ? "currentColor" : "none"} />
              <span className="text-[13.5px] font-bold">{g}</span>
              <span className="text-[10.5px] font-medium opacity-75 -mt-0.5">customer</span>
            </button>
          );
        })}
      </div>

      <button type="button" onClick={() => setMore((m) => !m)} className="mt-5 flex items-center gap-1.5 text-[13.5px] font-bold text-ink/60 hover:text-ink">
        <ChevronDown size={16} className={`transition-transform ${more ? "rotate-180" : ""}`} /> {more ? "Fewer details" : "More details (optional)"}
      </button>
      {more && (
        <div className="mt-2">
          <Label>Purpose</Label>
          <div className="flex flex-wrap gap-2">{PURPOSE.map((v) => <Chip key={v} on={f.purpose === v} onClick={() => set("purpose", f.purpose === v ? "" : v)}>{v}</Chip>)}</div>
          <Label>Loan</Label>
          <div className="flex flex-wrap gap-2">{LOAN.map((v) => <Chip key={v} on={f.loan === v} onClick={() => set("loan", f.loan === v ? "" : v)}>{v}</Chip>)}</div>
          <Label>Planning to buy</Label>
          <div className="flex flex-wrap gap-2">{TIMELINE.map((v) => <Chip key={v} on={f.timeline === v} onClick={() => set("timeline", f.timeline === v ? "" : v)}>{v}</Chip>)}</div>
        </div>
      )}

      {msg && <p className="text-[13px] text-coral mt-4 font-semibold">{msg}</p>}
      <div className="mt-6 flex gap-3">
        {onCancel && <button type="button" onClick={onCancel} className="rip h-[3.3rem] px-6 rounded-2xl border border-ink/15 text-ink font-bold text-[14px] active:scale-95 transition">Cancel</button>}
        <button type="button" onClick={() => save(false)} className="rip flex-1 h-[3.3rem] rounded-2xl bg-ink text-white font-bold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition shadow-[0_12px_24px_-12px_rgba(27,42,74,0.8)]">
          <Check size={18} /> {editing ? "Save changes" : "Save buyer"}
        </button>
      </div>
      {isValidPhone(f.phone) && (
        <button
          type="button"
          onClick={() => save(true)}
          className="rip mt-3 w-full h-[3.1rem] rounded-2xl bg-white ring-2 ring-[#C89B3C] text-[#8A5A12] font-bold text-[14.5px] flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Home size={17} /> {editing ? "Save & send property" : "Save & send property to this buyer"}
        </button>
      )}
    </div>
  );
}

/** The pasted requirement on a buyer card, with a one-tap Copy. */
function RequirementBox({ text, q }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const long = text.length > 180 || text.split("\n").length > 4;
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = document.createElement("textarea");
      t.value = text;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  return (
    <div className="mt-3 rounded-2xl bg-[#F8F5EF] ring-1 ring-ink/[0.05] p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A8782A] flex items-center gap-1.5"><ClipboardList size={13} /> Requirement</p>
        <button
          type="button"
          onClick={copy}
          className={`h-8 px-3 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 transition active:scale-95 ${copied ? "bg-[#1F6F5C] text-white" : "bg-white ring-1 ring-ink/10 text-ink/70"}`}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className={`mt-1.5 text-[13.5px] text-ink/75 leading-relaxed whitespace-pre-line break-words ${long && !open ? "line-clamp-4" : ""}`}><Hi text={text} q={q} /></p>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="mt-1 text-[12.5px] font-bold text-[#8A5A12]">{open ? "Show less" : "Read more"}</button>
      )}
    </div>
  );
}

function BuyerCard({ n, q, onEdit, onDelete, onTransfer, onSendProperty, onVoice, sentMap }) {
  const m = GRADE_META[n.grade] || GRADE_META.Normal;
  const Icon = m.icon;
  const [armed, setArmed] = useState("");
  const timer = useRef(null);
  const done = n.status === "transferred";

  function arm(kind) {
    setArmed(kind);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setArmed(""), 3500);
  }
  const range = parseRange(n.budget);
  const msg = `Hi${n.name ? ` ${n.name.split(" ")[0]}` : ""}, this is Middle Class Mediator. I have some ${n.propertyType ? shortType(n.propertyType).toLowerCase() : "property"} options${n.project ? ` (${n.project})` : ""}${n.location ? ` in ${n.location}` : ""}${n.budget ? ` within your budget (${n.budget})` : ""}. Can I share the details?`;

  return (
    <article className="relative rounded-3xl bg-surface ring-1 ring-ink/[0.07] shadow-[0_14px_30px_-24px_rgba(17,27,51,0.5)] overflow-hidden">
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: m.color }} aria-hidden="true" />
      <div className="pl-5 pr-4 pt-4 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-[1.1rem] text-ink leading-tight truncate"><Hi text={n.name || "No name"} q={q} /></h3>
            {n.phone && <p className="text-[14px] font-semibold text-ink/60 mt-0.5 tabular-nums">+91 {n.phone.slice(0, 5)} {n.phone.slice(5)}</p>}
          </div>
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 h-8 text-[12px] font-bold" style={{ backgroundColor: m.soft, color: m.color }}>
            <Icon size={14} fill={n.grade === "Excellent" ? "currentColor" : "none"} /> {n.grade}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-[13px] font-semibold">
          {n.location && <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/80"><MapPin size={14} /> <Hi text={n.location} q={q} /></span>}
          {splitTypes(n.propertyType).map((t) => <span key={t} className="inline-flex items-center rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/80">{shortOne(t)}</span>)}
          {n.budget && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7EBD2] px-3 h-8 text-[#7A5712]">
              <Wallet size={14} /> {range && range[0] && range[1] !== Infinity && range[1] > range[0] ? `${fmtShort(range[0])} → ${fmtShort(range[1])}` : n.budget}
            </span>
          )}
          {n.purpose && <span className="inline-flex items-center rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/70">{n.purpose}</span>}
          {n.timeline && <span className="inline-flex items-center rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/70">{n.timeline}</span>}
          {n.loan && <span className="inline-flex items-center rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/70">{n.loan}</span>}
        </div>
        {n.notes && <RequirementBox text={n.notes} q={q} />}
        <div className="mt-3">
          <VoiceRecorder compact value={n.voiceNotes} onChange={(v) => onVoice(n.id, v)} />
        </div>

        {done && (
          <Link to="/control/dashboard" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#E3F1EC] text-[#1F6F5C] px-3.5 h-8 text-[12.5px] font-bold">
            <LayoutDashboard size={14} /> In the main dashboard <Check size={14} />
          </Link>
        )}

        {n.phone && (
          <button
            type="button"
            onClick={() => onSendProperty(n)}
            className="rip mt-4 w-full h-12 rounded-2xl text-white font-bold text-[14.5px] flex items-center justify-center gap-2 active:scale-[0.98] transition shadow-[0_12px_24px_-14px_rgba(138,90,18,0.9)]"
            style={{ background: "linear-gradient(110deg,#A8782A,#C89B3C 55%,#D9B25A)" }}
          >
            <Home size={17} /> Send property details
            {Object.keys(sentMap?.[n.id] || {}).length > 0 && (
              <span className="ml-1 rounded-full bg-white/25 px-2 h-6 inline-flex items-center text-[11.5px]">{Object.keys(sentMap[n.id]).length} sent</span>
            )}
          </button>
        )}

        <div className={`mt-2.5 grid gap-2 ${n.phone ? "grid-cols-4" : "grid-cols-2"}`}>
          {n.phone && (
            <>
              <a href={callLink(n.phone)} className="rip h-[3.6rem] rounded-2xl bg-ink text-white flex flex-col items-center justify-center gap-0.5 active:scale-95 transition">
                <PhoneIcon size={18} /><span className="text-[11px] font-bold">Call</span>
              </a>
              <a href={whatsappLink(`91${n.phone}`, msg)} target="_blank" rel="noopener noreferrer" className="rip h-[3.6rem] rounded-2xl bg-whatsapp text-white flex flex-col items-center justify-center gap-0.5 active:scale-95 transition">
                <MessageCircle size={18} /><span className="text-[11px] font-bold">WhatsApp</span>
              </a>
            </>
          )}
          <button type="button" onClick={() => onEdit(n)} className="rip h-[3.6rem] rounded-2xl bg-ink/[0.06] text-ink flex flex-col items-center justify-center gap-0.5 active:scale-95 transition">
            <Pencil size={17} /><span className="text-[11px] font-bold">Edit</span>
          </button>
          <button
            type="button"
            onClick={() => (armed === "del" ? (onDelete(n.id), setArmed("")) : arm("del"))}
            aria-label={armed === "del" ? "Confirm delete" : "Delete"}
            className={`rip h-[3.6rem] rounded-2xl flex flex-col items-center justify-center gap-0.5 active:scale-95 transition ${armed === "del" ? "bg-coral text-white" : "bg-coral/10 text-coral"}`}
          >
            <Trash2 size={17} /><span className="text-[11px] font-bold">{armed === "del" ? "Sure?" : "Delete"}</span>
          </button>
        </div>
        {!done && (
          <button
            type="button"
            onClick={() => (armed === "send" ? (onTransfer(n.id), setArmed("")) : arm("send"))}
            className={`rip mt-2 w-full h-11 rounded-2xl text-[13.5px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition ${armed === "send" ? "bg-[#1F6F5C] text-white" : "bg-[#F7EBD2] text-[#7A5712]"}`}
          >
            <LayoutDashboard size={16} /> {armed === "send" ? "Tap again to send to main dashboard" : "Send to main dashboard"}
          </button>
        )}
      </div>
    </article>
  );
}

function ProjectSection({ name, items, total, open, onToggle, q, onAddHere, onRename, onDelete, cardProps }) {
  const [c1, c2] = colorFor(name);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(name);
  const [armed, setArmed] = useState(false);
  const [menu, setMenu] = useState(false);
  const timer = useRef(null);
  const isNone = name === NO_PROJECT;
  const ex = items.filter((n) => n.grade === "Excellent").length;
  const good = items.filter((n) => n.grade === "Good").length;
  const sent = items.filter((n) => n.status === "transferred").length;

  function saveName() {
    const v = draft.trim();
    if (v && v !== name) onRename(name, v);
    setRenaming(false);
  }
  function armDelete() {
    if (armed) {
      setArmed(false);
      onDelete(name);
      return;
    }
    setArmed(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setArmed(false), 3500);
  }

  return (
    <section className="rounded-[1.6rem] overflow-hidden bg-surface ring-1 ring-ink/[0.07] shadow-[0_16px_34px_-26px_rgba(17,27,51,0.55)]">
      <div className="relative text-white" style={{ background: `linear-gradient(120deg, ${c1}, ${c2})` }}>
        <span className="absolute -right-6 -top-8 w-32 h-32 rounded-full bg-white/[0.07]" aria-hidden="true" />
        <span className="absolute right-16 -bottom-10 w-24 h-24 rounded-full bg-white/[0.05]" aria-hidden="true" />
        {renaming ? (
          <div className="relative p-3.5 flex gap-2">
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveName();
                if (e.key === "Escape") setRenaming(false);
              }}
              aria-label="Project name"
              className="flex-1 min-w-0 h-11 rounded-xl bg-white/95 text-ink px-3.5 text-[15px] font-semibold outline-none"
            />
            <button type="button" onClick={saveName} className="rip h-11 px-4 rounded-xl bg-white text-ink font-bold text-[13.5px] active:scale-95 transition"><Check size={17} /></button>
            <button type="button" onClick={() => setRenaming(false)} aria-label="Cancel rename" className="h-11 w-11 rounded-xl bg-white/15 flex items-center justify-center"><X size={17} /></button>
          </div>
        ) : (
          <div className="relative flex items-center">
            <button type="button" onClick={onToggle} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-3 p-3.5 pr-2 text-left">
              <span className="shrink-0 w-11 h-11 rounded-2xl bg-white/15 ring-1 ring-white/20 flex items-center justify-center">
                {isNone ? <Inbox size={20} /> : open ? <FolderOpen size={20} /> : <Building2 size={20} />}
              </span>
              <span className="min-w-0">
                <span className="block font-display font-bold text-[1.12rem] leading-tight line-clamp-2 break-words">
                  {isNone ? "No project" : <Hi text={name} q={q} />}
                </span>
                <span className="block text-[12px] font-semibold text-white/75 mt-0.5">
                  {q && items.length !== total ? `${items.length} of ${total} buyers` : `${total} buyer${total === 1 ? "" : "s"}`}
                  {ex > 0 && ` · ★ ${ex}`}{good > 0 && ` · 👍 ${good}`}{sent > 0 && ` · ✓ ${sent} sent`}
                </span>
              </span>
              <ChevronDown size={20} className={`ml-auto shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            <div className="flex items-center gap-1.5 pr-3">
              <button type="button" onClick={() => onAddHere(name)} aria-label={`Add buyer to ${name || "No project"}`} className="rip w-10 h-10 rounded-xl bg-white text-ink flex items-center justify-center active:scale-90 transition shadow-sm"><Plus size={19} /></button>
              {!isNone && (
                <button type="button" onClick={() => { setMenu((m) => !m); setArmed(false); }} aria-label={`More options for ${name}`} aria-expanded={menu} className={`w-10 h-10 rounded-xl flex items-center justify-center active:scale-90 transition ${menu ? "bg-white/30" : "bg-white/15"}`}>
                  <MoreVertical size={18} />
                </button>
              )}
            </div>
          </div>
        )}
        {menu && !renaming && !isNone && (
          <div className="relative px-3.5 pb-3.5 flex flex-wrap gap-2">
            <button type="button" onClick={() => { setDraft(name); setRenaming(true); setMenu(false); }} className="h-10 px-4 rounded-xl bg-white/15 ring-1 ring-white/20 text-[13.5px] font-bold inline-flex items-center gap-2 active:scale-95 transition">
              <Pencil size={15} /> Rename
            </button>
            <button type="button" onClick={armDelete} aria-label={armed ? `Confirm delete ${name}` : `Delete ${name}`} className={`h-10 px-4 rounded-xl text-[13.5px] font-bold inline-flex items-center gap-2 active:scale-95 transition ${armed ? "bg-coral" : "bg-white/15 ring-1 ring-white/20"}`}>
              <Trash2 size={15} /> {armed ? "Tap again to delete" : "Delete heading"}
            </button>
            {armed && <p className="w-full text-[12px] font-semibold text-white/85">{total ? "Its buyers move to No project." : "This heading has no buyers."}</p>}
          </div>
        )}
      </div>
      {open && (
        <div className="p-3 grid gap-3 bg-[#FAF7F1]">
          {items.map((n) => <BuyerCard key={n.id} n={n} q={q} {...cardProps} />)}
          {items.length === 0 && (
            <button type="button" onClick={() => onAddHere(name)} className="rip rounded-2xl border-2 border-dashed border-ink/15 py-6 text-center text-ink/55 text-[14px] font-semibold flex flex-col items-center gap-1.5 hover:border-[#C89B3C] hover:text-[#8A5A12] transition">
              <Plus size={20} /> No buyers yet. Add the first one here.
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default function BuyerNotes() {
  const [password, setPassword] = useState(readPw);
  const { notes, sync, add, update, remove, transfer, renameProject, syncNow } = useBuyerNotes(password);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [savedProjects, setSavedProjects] = useState(() => loadJson(PROJ_KEY, []));
  const [closed, setClosed] = useState(() => loadJson(OPEN_KEY, []));
  const [formProject, setFormProject] = useState(() => loadJson("mcm_buyerr_last_project", ""));
  const [formKey, setFormKey] = useState(0);
  const toastTimer = useRef(null);
  const formRef = useRef(null);
  const [sendTo, setSendTo] = useState(null); // buyer the property picker is open for
  const [sentMap, setSentMap] = useState(readSent);

  // upload voice notes that are still only on this phone (now, when back online, and after saves)
  useEffect(() => {
    syncVoice(notes, update);
    const again = () => syncVoice(notes, update);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [notes, update]);

  function flash(t) {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }

  // every heading: the saved ones plus any that buyers already carry (from other devices too)
  const projects = useMemo(() => {
    const out = [];
    const push = (p) => {
      const v = (p || "").trim();
      if (v && !out.some((x) => sameName(x, v))) out.push(v);
    };
    savedProjects.forEach(push);
    [...notes].sort((a, b) => b.createdAt - a.createdAt).forEach((n) => push(n.project));
    return out;
  }, [savedProjects, notes]);

  function storeProjects(list) {
    setSavedProjects(list);
    saveJson(PROJ_KEY, list);
  }
  function addProject(name) {
    if (!projects.some((p) => sameName(p, name))) storeProjects([name, ...savedProjects]);
  }

  const projectCounts = useMemo(() => {
    const m = {};
    notes.forEach((n) => {
      const p = projects.find((x) => sameName(x, n.project));
      if (p) m[p] = (m[p] || 0) + 1;
    });
    return m;
  }, [notes, projects]);

  const counts = useMemo(() => ({
    total: notes.length,
    Excellent: notes.filter((n) => n.grade === "Excellent").length,
    Good: notes.filter((n) => n.grade === "Good").length,
    Normal: notes.filter((n) => n.grade === "Normal").length,
    sent: notes.filter((n) => n.status === "transferred").length,
  }), [notes]);

  const recentAreas = useMemo(() => {
    const seen = [];
    for (const n of [...notes].sort((a, b) => b.createdAt - a.createdAt)) {
      const l = (n.location || "").trim();
      if (l && !seen.some((s) => s.toLowerCase() === l.toLowerCase())) seen.push(l);
    }
    return seen.slice(0, 6);
  }, [notes]);

  const q = query.trim().toLowerCase();

  // buyers grouped under their project heading, after the filter + search
  const groups = useMemo(() => {
    const byFilter = (n) => {
      if (filter === "Sent") return n.status === "transferred";
      if (filter !== "All" && n.grade !== filter) return false;
      return true;
    };
    const fieldHit = (n) => [n.name, n.phone, n.location, n.propertyType, n.budget, n.notes, n.purpose].some((v) => String(v || "").toLowerCase().includes(q));
    const names = [...projects, NO_PROJECT];
    return names
      .map((name) => {
        const all = notes.filter((n) => (name === NO_PROJECT ? !(n.project || "").trim() || !projects.some((p) => sameName(p, n.project)) : sameName(n.project, name)));
        const headingHit = !!q && name !== NO_PROJECT && name.toLowerCase().includes(q);
        const items = all
          .filter(byFilter)
          .filter((n) => !q || headingHit || fieldHit(n))
          .sort((a, b) => b.createdAt - a.createdAt);
        return { name, items, total: all.length, headingHit };
      })
      .filter((g) => {
        if (q) return g.items.length > 0 || g.headingHit;
        if (filter !== "All") return g.items.length > 0;
        return g.name !== NO_PROJECT || g.total > 0;
      });
  }, [notes, projects, filter, q]);

  const matchCount = groups.reduce((s, g) => s + g.items.length, 0);

  function toggle(name) {
    const key = name || "__none";
    const next = closed.includes(key) ? closed.filter((k) => k !== key) : [...closed, key];
    setClosed(next);
    saveJson(OPEN_KEY, next);
  }
  const isOpen = (name) => !!q || !closed.includes(name || "__none");
  function setAll(open) {
    const next = open ? [] : groups.map((g) => g.name || "__none");
    setClosed(next);
    saveJson(OPEN_KEY, next);
  }

  function addHere(name) {
    setEditing(null);
    setFormProject(name);
    saveJson("mcm_buyerr_last_project", name);
    setFormKey((k) => k + 1);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  function rename(from, to) {
    const clash = projects.find((p) => sameName(p, to) && !sameName(p, from));
    const final = clash || to;
    renameProject(from, final);
    storeProjects([final, ...savedProjects.filter((p) => !sameName(p, from) && !sameName(p, final))]);
    if (sameName(formProject, from)) setFormProject(final);
    flash(clash ? `Merged into ${final} ✓` : "Renamed ✓");
  }
  function deleteProject(name) {
    renameProject(name, NO_PROJECT);
    storeProjects(savedProjects.filter((p) => !sameName(p, name)));
    if (sameName(formProject, name)) setFormProject("");
    flash("Heading deleted");
  }

  function saveNew(data, andSend) {
    const created = add(data);
    if (andSend && created?.phone) setSendTo(created);
    if (data.project) addProject(data.project);
    setFormProject(data.project);
    saveJson("mcm_buyerr_last_project", data.project);
    flash(data.project ? `Saved in ${data.project} ✓` : "Saved ✓");
  }
  function saveEdit(data, andSend) {
    update(editing.id, data);
    if (andSend && data.phone) setSendTo({ ...editing, ...data });
    if (data.project) addProject(data.project);
    setEditing(null);
    flash("Updated ✓");
  }

  const filters = [["All", counts.total], ["Excellent", counts.Excellent], ["Good", counts.Good], ["Normal", counts.Normal], ["Sent", counts.sent]];
  const cardProps = {
    sentMap,
    onSendProperty: (x) => setSendTo(x),
    onVoice: (id, v) => update(id, { voiceNotes: v }),
    onEdit: (x) => {
      setEditing(x);
      setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    },
    onDelete: (id) => {
      remove(id);
      if (editing?.id === id) setEditing(null);
      flash("Deleted");
    },
    onTransfer: (id) => {
      transfer(id);
      flash(password ? "Sent to your dashboard ✓" : "Will send once you connect ✓");
    },
  };

  return (
    <div className="min-h-screen bg-canvas pb-16">
      <BrandHeader
        color="#C89B3C"
        right={<SyncBadge sync={sync} onClick={syncNow} />}
      />
      <div className="max-w-2xl mx-auto px-4 sm:px-5">
        <div className="mt-6 mb-5">
          <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-[#A8782A] flex items-center gap-1.5"><NotebookPen size={14} /> Private</p>
          <h1 className="font-display font-bold text-[1.9rem] text-ink leading-tight">Buyer notes</h1>
          <p className="text-[14.5px] text-ink/60 mt-1">Keep buyers under each project. Send the serious ones to your main dashboard.</p>
        </div>

        {(!password || sync === "auth") && (
          <div className="mb-5">
            <AuthBox onAuthed={setPassword} />
          </div>
        )}

        <div className="grid grid-cols-4 gap-2.5 mb-5">
          {[
            ["Projects", projects.length, "#8A5A12"],
            ["Buyers", counts.total, "#1B2A4A"],
            ["Excellent", counts.Excellent, GRADE_META.Excellent.color],
            ["Sent", counts.sent, "#A8782A"],
          ].map(([l, v, c]) => (
            <div key={l} className="rounded-2xl bg-surface ring-1 ring-ink/[0.06] py-3 text-center">
              <p className="font-display font-bold text-[1.45rem] leading-none tabular-nums" style={{ color: c }}>{v}</p>
              <p className="text-[11px] font-semibold text-ink/50 mt-1.5 uppercase tracking-wide">{l}</p>
            </div>
          ))}
        </div>

        <div ref={formRef} className="scroll-mt-4">
          {editing ? (
            <BuyerForm key={editing.id} initial={{ ...empty, ...editing }} onSave={saveEdit} onCancel={() => setEditing(null)} recentAreas={recentAreas} projects={projects} projectCounts={projectCounts} onNewProject={addProject} />
          ) : (
            <BuyerForm key={`new-${formKey}`} onSave={saveNew} recentAreas={recentAreas} projects={projects} projectCounts={projectCounts} defaultProject={formProject} onNewProject={addProject} />
          )}
        </div>

        <div className="mt-8">
          <div className="flex items-end justify-between gap-3 mb-3">
            <h2 className="font-display font-bold text-[1.3rem] text-ink">Projects & buyers</h2>
            {groups.length > 1 && !q && (
              <button type="button" onClick={() => setAll(closed.length > 0)} className="text-[12.5px] font-bold text-ink/55 hover:text-ink flex items-center gap-1">
                {closed.length > 0 ? <><ChevronsUpDown size={15} /> Open all</> : <><ChevronsDownUp size={15} /> Close all</>}
              </button>
            )}
          </div>
          <div className="relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search project, name, area…" aria-label="Search projects and buyers" className={`${inputCls} pl-11 pr-11`} />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-ink/5 flex items-center justify-center text-ink/55"><X size={16} /></button>
            )}
          </div>
          {q && (
            <p className="mt-2 text-[13px] font-semibold text-ink/55">
              {matchCount} buyer{matchCount === 1 ? "" : "s"} in {groups.length} project{groups.length === 1 ? "" : "s"} match “{query.trim()}”
            </p>
          )}
          <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {filters.map(([f, c]) => (
              <Chip key={f} on={filter === f} onClick={() => setFilter(f)} color={GRADE_META[f]?.color || "#1B2A4A"}>{f} <span className="opacity-70 ml-0.5">{c}</span></Chip>
            ))}
          </div>

          <div className="mt-4 grid gap-4">
            {groups.map((g) => (
              <ProjectSection
                key={g.name || "__none"}
                name={g.name}
                items={g.items}
                total={g.total}
                open={isOpen(g.name)}
                onToggle={() => toggle(g.name)}
                q={q}
                onAddHere={addHere}
                onRename={rename}
                onDelete={deleteProject}
                cardProps={cardProps}
              />
            ))}
            {groups.length === 0 && (
              <div className="rounded-3xl bg-surface ring-1 ring-ink/[0.06] p-8 text-center">
                <p className="font-display font-bold text-[1.1rem] text-ink">{notes.length || projects.length ? "Nothing matches" : "No buyers yet"}</p>
                <p className="text-[14px] text-ink/55 mt-1">{notes.length || projects.length ? "Try another search or filter." : "Create a project above (like “Rukmani project”) and add your first buyer."}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {sendTo && (
        <SendPropertySheet
          note={sendTo}
          onClose={() => setSendTo(null)}
          onSent={() => setSentMap(readSent())}
        />
      )}

      {toast && (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-6 z-50 rounded-full bg-ink text-white text-[14px] font-semibold px-5 h-11 flex items-center shadow-[0_14px_30px_-10px_rgba(17,27,51,0.7)]" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
          {toast}
        </div>
      )}
    </div>
  );
}
