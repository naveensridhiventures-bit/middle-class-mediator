import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Phone as PhoneIcon, MessageCircle, Pencil, Trash2, Send, Check, Search, Star, ThumbsUp, UserRound, MapPin,
  Plus, X, Cloud, CloudOff, Loader2, Lock, ChevronDown, LayoutDashboard, Wallet, NotebookPen,
} from "lucide-react";
import BrandHeader from "../components/wizard/BrandHeader";
import BudgetRange from "../components/common/BudgetRange";
import useBuyerNotes, { GRADES } from "../lib/buyerNotes";
import { adminLogin } from "../lib/api";
import { isValidPhone } from "../lib/validate";
import { whatsappLink, callLink } from "../lib/whatsapp";
import { parseRange, fmtShort } from "../lib/budget";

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
const shortType = (t) => (TYPES.find(([v]) => v === t) || [t, t])[1];

const AREAS = ["Ambattur", "Avadi", "Anna Nagar", "Porur", "Tambaram", "Velachery", "OMR", "Poonamallee", "Madhavaram", "Perambur", "Guindy", "Chromepet"];
const PURPOSE = ["Own Use", "Investment"];
const LOAN = ["Loan needed", "No loan"];
const TIMELINE = ["Immediately", "Within 1 Month", "Within 3 Months", "Just Exploring"];

const GRADE_META = {
  Excellent: { icon: Star, color: "#1F6F5C", soft: "#E3F1EC", label: "Excellent customer" },
  Good: { icon: ThumbsUp, color: "#B8861F", soft: "#F8EDD2", label: "Good customer" },
  Normal: { icon: UserRound, color: "#3F5F8F", soft: "#E6ECF5", label: "Normal customer" },
};

const empty = { name: "", phone: "", location: "", propertyType: "", budget: "", grade: "Good", purpose: "", loan: "", timeline: "", notes: "" };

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
    <p className="font-display font-bold text-ink text-[15px] mb-2 mt-5 first:mt-0 flex items-baseline gap-2">
      {children}
      {hint && <span className="font-body font-medium text-[12px] text-ink/40">{hint}</span>}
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

function BuyerForm({ initial, onSave, onCancel, recentAreas }) {
  const [f, setF] = useState(initial || empty);
  const [more, setMore] = useState(!!(initial && (initial.purpose || initial.loan || initial.timeline || initial.notes)));
  const [msg, setMsg] = useState("");
  const nameRef = useRef(null);
  const editing = !!initial;
  const set = (k, v) => {
    setF((p) => ({ ...p, [k]: v }));
    setMsg("");
  };

  function save() {
    if (!f.name.trim() && !isValidPhone(f.phone)) {
      setMsg("Add a name or a 10-digit number.");
      nameRef.current?.focus();
      return;
    }
    if (f.phone && !isValidPhone(f.phone)) {
      setMsg("Enter all 10 digits of the number.");
      return;
    }
    onSave({ ...f, name: f.name.trim(), location: f.location.trim(), notes: f.notes.trim() });
    if (!editing) {
      setF(empty);
      setMore(false);
      nameRef.current?.focus();
    }
  }

  const areaChips = [...new Set([...recentAreas, ...AREAS])].slice(0, 10);

  return (
    <div className="rounded-[1.75rem] bg-surface ring-1 ring-ink/[0.07] shadow-[0_18px_40px_-28px_rgba(17,27,51,0.45)] p-5 sm:p-6" style={{ "--accent": "#C89B3C" }}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-[1.25rem] text-ink flex items-center gap-2">
          {editing ? <Pencil size={18} className="text-[#A8782A]" /> : <Plus size={20} className="text-[#A8782A]" />}
          {editing ? "Edit buyer" : "Add a buyer"}
        </h2>
        {onCancel && (
          <button type="button" onClick={onCancel} aria-label="Cancel" className="w-9 h-9 rounded-full bg-ink/5 flex items-center justify-center text-ink/60 hover:bg-ink/10">
            <X size={18} />
          </button>
        )}
      </div>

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

      <Label>Property</Label>
      <div className="flex flex-wrap gap-2">
        {TYPES.map(([v, l]) => (
          <Chip key={v} on={f.propertyType === v} onClick={() => set("propertyType", f.propertyType === v ? "" : v)}>{l}</Chip>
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
          <Label>Notes</Label>
          <textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} rows={3} placeholder="Anything to remember about this customer" className={`${inputCls} h-auto py-3 resize-y`} />
        </div>
      )}

      {msg && <p className="text-[13px] text-coral mt-4 font-semibold">{msg}</p>}
      <div className="mt-6 flex gap-3">
        {onCancel && <button type="button" onClick={onCancel} className="rip h-[3.3rem] px-6 rounded-2xl border border-ink/15 text-ink font-bold text-[14px] active:scale-95 transition">Cancel</button>}
        <button type="button" onClick={save} className="rip flex-1 h-[3.3rem] rounded-2xl bg-ink text-white font-bold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition shadow-[0_12px_24px_-12px_rgba(27,42,74,0.8)]">
          <Check size={18} /> {editing ? "Save changes" : "Save buyer"}
        </button>
      </div>
    </div>
  );
}

function BuyerCard({ n, onEdit, onDelete, onTransfer }) {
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
  const msg = `Hi${n.name ? ` ${n.name.split(" ")[0]}` : ""}, this is Middle Class Mediator. I have some ${n.propertyType ? shortType(n.propertyType).toLowerCase() : "property"} options${n.location ? ` in ${n.location}` : ""}${n.budget ? ` within your budget (${n.budget})` : ""}. Can I share the details?`;

  return (
    <article className="relative rounded-3xl bg-surface ring-1 ring-ink/[0.07] shadow-[0_14px_30px_-24px_rgba(17,27,51,0.5)] overflow-hidden">
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: m.color }} aria-hidden="true" />
      <div className="pl-5 pr-4 pt-4 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-[1.1rem] text-ink leading-tight truncate">{n.name || "No name"}</h3>
            {n.phone && <p className="text-[14px] font-semibold text-ink/60 mt-0.5 tabular-nums">+91 {n.phone.slice(0, 5)} {n.phone.slice(5)}</p>}
          </div>
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 h-8 text-[12px] font-bold" style={{ backgroundColor: m.soft, color: m.color }}>
            <Icon size={14} fill={n.grade === "Excellent" ? "currentColor" : "none"} /> {n.grade}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-[13px] font-semibold">
          {n.location && <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/80"><MapPin size={14} /> {n.location}</span>}
          {n.propertyType && <span className="inline-flex items-center rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/80">{shortType(n.propertyType)}</span>}
          {n.budget && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7EBD2] px-3 h-8 text-[#7A5712]">
              <Wallet size={14} /> {range && range[0] && range[1] !== Infinity && range[1] > range[0] ? `${fmtShort(range[0])} → ${fmtShort(range[1])}` : n.budget}
            </span>
          )}
          {n.purpose && <span className="inline-flex items-center rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/70">{n.purpose}</span>}
          {n.timeline && <span className="inline-flex items-center rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/70">{n.timeline}</span>}
          {n.loan && <span className="inline-flex items-center rounded-full bg-[#F1ECE3] px-3 h-8 text-ink/70">{n.loan}</span>}
        </div>
        {n.notes && <p className="mt-3 text-[13.5px] text-ink/65 leading-snug whitespace-pre-line">{n.notes}</p>}

        {done && (
          <Link to="/control/dashboard" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#E3F1EC] text-[#1F6F5C] px-3.5 h-8 text-[12.5px] font-bold">
            <LayoutDashboard size={14} /> In the main dashboard <Check size={14} />
          </Link>
        )}

        <div className="mt-4 flex items-center gap-2">
          {n.phone && (
            <>
              <a href={callLink(n.phone)} aria-label="Call" className="rip w-11 h-11 rounded-2xl bg-ink text-white flex items-center justify-center active:scale-95 transition"><PhoneIcon size={18} /></a>
              <a href={whatsappLink(`91${n.phone}`, msg)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="rip w-11 h-11 rounded-2xl bg-whatsapp text-white flex items-center justify-center active:scale-95 transition"><MessageCircle size={18} /></a>
            </>
          )}
          <button type="button" onClick={() => onEdit(n)} aria-label="Edit" className="rip w-11 h-11 rounded-2xl bg-ink/[0.06] text-ink flex items-center justify-center active:scale-95 transition"><Pencil size={17} /></button>
          {!done && (
            <button
              type="button"
              onClick={() => (armed === "send" ? (onTransfer(n.id), setArmed("")) : arm("send"))}
              className={`rip flex-1 min-w-0 h-11 rounded-2xl text-[13px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition ${armed === "send" ? "bg-[#1F6F5C] text-white" : "bg-[#F7EBD2] text-[#7A5712]"}`}
            >
              <Send size={15} /> {armed === "send" ? "Tap to confirm" : "To dashboard"}
            </button>
          )}
          <button
            type="button"
            onClick={() => (armed === "del" ? (onDelete(n.id), setArmed("")) : arm("del"))}
            aria-label={armed === "del" ? "Confirm delete" : "Delete"}
            className={`rip h-11 rounded-2xl flex items-center justify-center gap-1.5 active:scale-95 transition ${armed === "del" ? "bg-coral text-white px-3.5 text-[13px] font-bold" : "w-11 bg-coral/10 text-coral"} ${done ? "ml-auto" : ""}`}
          >
            <Trash2 size={17} /> {armed === "del" && "Delete?"}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function BuyerNotes() {
  const [password, setPassword] = useState(readPw);
  const { notes, sync, add, update, remove, transfer, syncNow } = useBuyerNotes(password);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);

  function flash(t) {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }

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

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (filter === "Sent") return n.status === "transferred";
        if (filter !== "All" && n.grade !== filter) return false;
        if (!q) return true;
        return [n.name, n.phone, n.location, n.propertyType, n.budget, n.notes].some((v) => String(v || "").toLowerCase().includes(q));
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [notes, filter, query]);

  function saveNew(data) {
    add(data);
    flash("Saved ✓");
  }
  function saveEdit(data) {
    update(editing.id, data);
    setEditing(null);
    flash("Updated ✓");
  }

  const filters = [["All", counts.total], ["Excellent", counts.Excellent], ["Good", counts.Good], ["Normal", counts.Normal], ["Sent", counts.sent]];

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
          <p className="text-[14.5px] text-ink/60 mt-1">Jot down who is looking for what. Send the serious ones to your main dashboard.</p>
        </div>

        {!password && (
          <div className="mb-5">
            <AuthBox onAuthed={setPassword} />
          </div>
        )}
        {password && sync === "auth" && (
          <div className="mb-5">
            <AuthBox onAuthed={setPassword} />
          </div>
        )}

        <div className="grid grid-cols-4 gap-2.5 mb-5">
          {[
            ["Buyers", counts.total, "#1B2A4A"],
            ["Excellent", counts.Excellent, GRADE_META.Excellent.color],
            ["Good", counts.Good, GRADE_META.Good.color],
            ["Sent", counts.sent, "#A8782A"],
          ].map(([l, v, c]) => (
            <div key={l} className="rounded-2xl bg-surface ring-1 ring-ink/[0.06] py-3 text-center">
              <p className="font-display font-bold text-[1.45rem] leading-none tabular-nums" style={{ color: c }}>{v}</p>
              <p className="text-[11px] font-semibold text-ink/50 mt-1.5 uppercase tracking-wide">{l}</p>
            </div>
          ))}
        </div>

        {editing ? (
          <BuyerForm key={editing.id} initial={editing} onSave={saveEdit} onCancel={() => setEditing(null)} recentAreas={recentAreas} />
        ) : (
          <BuyerForm key="new" onSave={saveNew} recentAreas={recentAreas} />
        )}

        <div className="mt-8">
          <div className="relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, number, area…" aria-label="Search buyers" className={`${inputCls} pl-11`} />
          </div>
          <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {filters.map(([f, c]) => (
              <Chip key={f} on={filter === f} onClick={() => setFilter(f)} color={GRADE_META[f]?.color || "#1B2A4A"}>{f} <span className="opacity-70 ml-0.5">{c}</span></Chip>
            ))}
          </div>

          <div className="mt-4 grid gap-3.5">
            {shown.map((n) => (
              <BuyerCard
                key={n.id}
                n={n}
                onEdit={(x) => {
                  setEditing(x);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onDelete={(id) => {
                  remove(id);
                  if (editing?.id === id) setEditing(null);
                  flash("Deleted");
                }}
                onTransfer={(id) => {
                  transfer(id);
                  flash(password ? "Sent to your dashboard ✓" : "Will send once you connect ✓");
                }}
              />
            ))}
            {shown.length === 0 && (
              <div className="rounded-3xl bg-surface ring-1 ring-ink/[0.06] p-8 text-center">
                <p className="font-display font-bold text-[1.1rem] text-ink">{notes.length ? "No buyers match" : "No buyers yet"}</p>
                <p className="text-[14px] text-ink/55 mt-1">{notes.length ? "Try another filter or search." : "Add your first buyer above. It only takes a few taps."}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {toast && (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-6 z-50 rounded-full bg-ink text-white text-[14px] font-semibold px-5 h-11 flex items-center shadow-[0_14px_30px_-10px_rgba(17,27,51,0.7)]" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
          {toast}
        </div>
      )}
    </div>
  );
}
