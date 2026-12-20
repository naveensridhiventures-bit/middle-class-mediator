import { useEffect, useMemo, useState } from "react";
import { X, Search, Check, MapPin, Send, Sparkles, Loader2, Home, CheckCheck } from "lucide-react";
import useProperties from "../../lib/useProperties";
import { shareCaption } from "../../lib/shareProperty";
import { optimizedImageUrl } from "../../lib/cloudinary";
import { whatsappLink } from "../../lib/whatsapp";
import { parseRange } from "../../lib/budget";
import { readSent, markSent } from "../../lib/sentProperties";
import { splitTypes } from "../../lib/propertyTypes";

const TYPE_WORDS = {
  "Plot / Land": ["plot", "land"],
  "Home / Independent House": ["house", "home", "independent"],
  "Apartment / Flat": ["flat", "apartment"],
  Villa: ["villa"],
  "Shop / Retail": ["shop", "retail"],
  "Office / Commercial Space": ["office", "commercial"],
  Hotel: ["hotel"],
  Restaurant: ["restaurant"],
  Saloon: ["saloon", "salon"],
};

/** How well a property fits the buyer: 0–3 (area, type, budget). */
function fit(n, l) {
  const why = [];
  const want = (n.location || "").toLowerCase().split(/[,/]| and /).map((s) => s.trim()).filter((s) => s.length > 2);
  const where = `${l.location} ${l.title}`.toLowerCase();
  if (want.some((w) => where.includes(w))) why.push("Area");
  const words = splitTypes(n.propertyType).flatMap((t) => TYPE_WORDS[t] || []);
  const what = `${l.type} ${l.title}`.toLowerCase();
  if (words.some((w) => what.includes(w))) why.push("Type");
  const r = parseRange(n.budget);
  if (r && l.priceNum) {
    const lo = r[0] * 0.9;
    const hi = r[1] === Infinity ? Infinity : r[1] * 1.1; // a little stretch either side
    if (l.priceNum >= lo && l.priceNum <= hi) why.push("Budget");
  }
  return why;
}

function firstName(n) {
  return (n.name || "").trim().split(/\s+/)[0] || "";
}

function messageFor(n, l, i, total) {
  const hi = firstName(n) ? `Hi ${firstName(n)} 👋` : "Hi 👋";
  const intro =
    i === 0
      ? `${hi}\nThis is *Middle Class Mediator*. Here ${total > 1 ? `are ${total} properties` : "is a property"} I picked for you${n.location ? ` (you were looking in ${n.location})` : ""} 👇`
      : `🏡 Option ${i + 1} of ${total}`;
  return `${intro}\n\n${shareCaption(l)}`;
}

export default function SendPropertySheet({ note, onClose, onSent }) {
  const { properties, error } = useProperties();
  const [q, setQ] = useState("");
  const [view, setView] = useState("best"); // best | all
  const [picked, setPicked] = useState([]); // property ids, in pick order
  const [queue, setQueue] = useState(null); // null, or { list, next }
  const [sent, setSent] = useState(() => readSent()[note.id] || {});
  const phone = String(note.phone || "").replace(/\D/g, "");
  const waNumber = phone.length === 10 ? `91${phone}` : phone;

  // close on Escape, keep the page behind from scrolling
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const rows = useMemo(() => {
    if (!properties) return [];
    const term = q.trim().toLowerCase();
    return properties
      .filter((l) => !l.sold)
      .map((l) => ({ l, why: fit(note, l) }))
      .filter(({ l }) => !term || [l.title, l.location, l.type, l.refId, l.price, l.id].some((v) => String(v || "").toLowerCase().includes(term)))
      .filter(({ why }) => view === "all" || term || why.length > 0)
      .sort((a, b) => b.why.length - a.why.length);
  }, [properties, q, view, note]);

  const bestCount = useMemo(() => (properties || []).filter((l) => !l.sold && fit(note, l).length > 0).length, [properties, note]);
  // nothing matches the buyer → show everything instead of an empty list
  useEffect(() => {
    if (properties && bestCount === 0) setView("all");
  }, [properties, bestCount]);

  const byId = useMemo(() => new Map((properties || []).map((l) => [l.id, l])), [properties]);

  function toggle(id) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  function sendAt(list, i) {
    const l = list[i];
    window.open(whatsappLink(waNumber, messageFor(note, l, i, list.length)), "_blank", "noopener");
    const all = markSent(note.id, l.id);
    setSent(all[note.id] || {});
    onSent?.();
    setQueue({ list, next: i + 1 });
  }

  function start() {
    const list = picked.map((id) => byId.get(id)).filter(Boolean);
    if (list.length) sendAt(list, 0);
  }

  const done = queue && queue.next >= queue.list.length;
  const nextUp = queue && !done ? queue.list[queue.next] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink-dark/50 backdrop-blur-[2px]" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Send property to ${note.name || "buyer"}`}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-canvas rounded-t-[2rem] sm:rounded-[2rem] overflow-hidden shadow-[0_-20px_50px_-20px_rgba(10,17,36,0.7)]"
      >
        {/* header */}
        <div className="relative text-white px-5 pt-5 pb-4" style={{ background: "linear-gradient(120deg,#1B2A4A,#2D4373)" }}>
          <span className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-white/[0.06]" aria-hidden="true" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11.5px] font-bold uppercase tracking-[0.16em] text-[#E6C47A] flex items-center gap-1.5"><Home size={13} /> Send property</p>
              <h2 className="font-display font-bold text-[1.35rem] leading-tight truncate mt-0.5">{note.name || "Buyer"}</h2>
              <p className="text-[13px] text-white/70 font-semibold tabular-nums">
                +91 {phone.slice(-10, -5)} {phone.slice(-5)}
                {note.location ? ` · ${note.location}` : ""}
                {note.budget ? ` · ${note.budget}` : ""}
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center active:scale-90 transition"><X size={19} /></button>
          </div>

          {!queue && (
            <>
              <div className="relative mt-4">
                <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search title, area, ref…"
                  aria-label="Search properties"
                  className="w-full h-11 rounded-2xl bg-white text-ink pl-10 pr-3 text-[15px] outline-none"
                />
              </div>
              <div className="relative mt-3 flex gap-2">
                {[["best", `✨ Best matches${properties ? ` ${bestCount}` : ""}`], ["all", `All${properties ? ` ${properties.filter((l) => !l.sold).length}` : ""}`]].map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setView(k)} className={`h-9 px-4 rounded-full text-[13px] font-bold transition ${view === k ? "bg-[#C89B3C] text-white" : "bg-white/10 text-white/80 ring-1 ring-white/15"}`}>
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* body */}
        {queue ? (
          <div className="flex-1 overflow-y-auto p-5">
            <div className="text-center">
              <span className={`mx-auto w-16 h-16 rounded-full flex items-center justify-center ${done ? "bg-[#1F6F5C]" : "bg-[#25D366]"} text-white shadow-[0_14px_30px_-12px_rgba(31,111,92,0.8)]`}>
                {done ? <CheckCheck size={30} /> : <Send size={26} />}
              </span>
              <h3 className="font-display font-bold text-[1.3rem] text-ink mt-3">
                {done ? `All ${queue.list.length} sent!` : `Sent ${queue.next} of ${queue.list.length}`}
              </h3>
              <p className="text-[14px] text-ink/60 mt-1">
                {done ? "Each one went with its photo preview and details." : "Press send in WhatsApp, then come back here for the next one."}
              </p>
            </div>
            <ol className="mt-5 grid gap-2">
              {queue.list.map((l, i) => (
                <li key={l.id} className={`flex items-center gap-3 rounded-2xl p-2.5 ring-1 ${i < queue.next ? "bg-[#E3F1EC] ring-[#1F6F5C]/15" : i === queue.next ? "bg-white ring-[#C89B3C]" : "bg-white ring-ink/[0.06]"}`}>
                  <Thumb l={l} size="w-12 h-12" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-bold text-ink truncate">{l.title}</span>
                    <span className="block text-[12.5px] text-ink/55 font-semibold">{l.price}</span>
                  </span>
                  {i < queue.next ? <Check size={19} className="text-[#1F6F5C] shrink-0" /> : <span className="text-[12px] font-bold text-ink/40 shrink-0">{i + 1}</span>}
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3 grid gap-2.5 content-start bg-[#FAF7F1]">
            {!properties && !error && (
              <p className="py-10 text-center text-ink/55 font-semibold flex items-center justify-center gap-2"><Loader2 size={18} className="animate-spin" /> Loading properties…</p>
            )}
            {error && !properties && <p className="py-10 text-center text-coral font-semibold">Couldn't load properties. Check the internet and try again.</p>}
            {properties && rows.length === 0 && (
              <div className="py-10 text-center">
                <p className="font-bold text-ink">No property matches</p>
                <button type="button" onClick={() => { setQ(""); setView("all"); }} className="mt-2 text-[14px] font-bold text-[#8A5A12] underline">Show all properties</button>
              </div>
            )}
            {rows.map(({ l, why }) => {
              const on = picked.includes(l.id);
              const order = picked.indexOf(l.id) + 1;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => toggle(l.id)}
                  aria-pressed={on}
                  className={`relative text-left flex gap-3 rounded-[1.3rem] p-2.5 bg-white transition active:scale-[0.99] ${on ? "ring-2 ring-[#C89B3C] shadow-[0_12px_26px_-18px_rgba(200,155,60,0.9)]" : "ring-1 ring-ink/[0.07]"}`}
                >
                  <Thumb l={l} size="w-[5.5rem] h-[5.5rem]" />
                  <span className="min-w-0 flex-1 py-0.5">
                    <span className="block font-display font-bold text-[1.05rem] text-ink leading-tight">{l.price || "Price on request"}</span>
                    <span className="block text-[13.5px] font-semibold text-ink/80 leading-snug line-clamp-2 mt-0.5">{l.title}</span>
                    {l.location && <span className="mt-1 flex items-center gap-1 text-[12.5px] text-ink/55 truncate"><MapPin size={12} className="shrink-0" /> {l.location}</span>}
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {why.map((w) => (
                        <span key={w} className="inline-flex items-center gap-0.5 rounded-full bg-[#E3F1EC] text-[#1F6F5C] px-2 h-5 text-[10.5px] font-bold"><Sparkles size={10} /> {w}</span>
                      ))}
                      {sent[l.id] && <span className="inline-flex items-center rounded-full bg-[#F7EBD2] text-[#7A5712] px-2 h-5 text-[10.5px] font-bold">Sent {new Date(sent[l.id]).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>}
                    </span>
                  </span>
                  <span className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-bold transition ${on ? "bg-[#C89B3C] text-white" : "bg-ink/[0.06] text-transparent"}`}>
                    {on ? order : <Check size={14} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* footer */}
        <div className="p-4 bg-surface border-t border-ink/[0.06]" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
          {!queue && (
            <button
              type="button"
              onClick={start}
              disabled={!picked.length || !phone}
              className="rip w-full h-14 rounded-2xl bg-[#25D366] text-white font-bold text-[16px] flex items-center justify-center gap-2 disabled:opacity-40 shadow-[0_14px_28px_-14px_rgba(37,211,102,0.9)] active:scale-[0.98] transition"
            >
              <Send size={18} />
              {!phone ? "Add a mobile number first" : picked.length ? `Send ${picked.length} ${picked.length === 1 ? "property" : "properties"} on WhatsApp` : "Pick properties to send"}
            </button>
          )}
          {nextUp && (
            <button type="button" onClick={() => sendAt(queue.list, queue.next)} className="rip w-full h-14 rounded-2xl bg-[#25D366] text-white font-bold text-[15.5px] flex items-center justify-center gap-2 active:scale-[0.98] transition">
              <Send size={18} /> <span className="truncate">Send next: {nextUp.title}</span>
            </button>
          )}
          {done && (
            <button type="button" onClick={onClose} className="rip w-full h-14 rounded-2xl bg-ink text-white font-bold text-[16px] active:scale-[0.98] transition">Done</button>
          )}
        </div>
      </div>
    </div>
  );
}

function Thumb({ l, size }) {
  const src = l.images?.[0] ? optimizedImageUrl(l.images[0], 240) : "";
  return (
    <span className={`${size} shrink-0 rounded-2xl overflow-hidden bg-gradient-to-br from-[#1B2A4A] to-[#2D4373] flex items-center justify-center`}>
      {src ? <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" /> : <Home size={22} className="text-white/50" />}
    </span>
  );
}
