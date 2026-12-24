import { useMemo, useRef, useState } from "react";
import { ClipboardPaste, Sparkles, X, Check, Phone, User, MapPin, Home, Wallet, Target, Landmark, Clock } from "lucide-react";
import { parseRequirement } from "../../lib/parseRequirement";
import { shortTypes } from "../../lib/propertyTypes";

const FOUND = [
  ["phone", "Mobile", Phone, (v) => `+91 ${v.slice(0, 5)} ${v.slice(5)}`],
  ["name", "Name", User],
  ["location", "Area", MapPin],
  ["propertyType", "Property", Home, shortTypes],
  ["budget", "Budget", Wallet],
  ["purpose", "Purpose", Target],
  ["loan", "Loan", Landmark],
  ["timeline", "When", Clock],
];

/**
 * The buyer's requirement / remarks box. Paste a WhatsApp message (button or
 * long-press), and "Fill the form" copies what it understood into the fields.
 */
export default function PasteRequirement({ value, onChange, form, onFill, areas }) {
  const box = useRef(null);
  const [hint, setHint] = useState("");
  const [filled, setFilled] = useState(0);
  const found = useMemo(() => parseRequirement(value, areas), [value, areas]);
  // only offer what would change something in the form
  const offers = FOUND.filter(([k]) => found[k] && String(found[k]) !== String(form[k] || ""));

  async function paste() {
    setHint("");
    setFilled(0);
    try {
      const t = await navigator.clipboard.readText();
      if (t && t.trim()) {
        onChange(value && value.trim() && !value.includes(t.trim()) ? `${value.trim()}\n${t.trim()}` : t.trim());
        return;
      }
      setHint("Clipboard is empty. Copy the buyer's message first.");
    } catch {
      setHint("Long-press inside the box below and tap Paste.");
    }
    box.current?.focus();
  }

  function fill() {
    const patch = {};
    offers.forEach(([k]) => (patch[k] = found[k]));
    onFill(patch);
    setFilled(offers.length);
    setTimeout(() => setFilled(0), 3500);
  }

  return (
    <div className="rounded-[1.4rem] p-[1.5px]" style={{ background: "linear-gradient(130deg,#C89B3C,#E9D29A 45%,#1B2A4A)" }}>
      <div className="rounded-[1.33rem] bg-white p-3.5">
        <div className="flex items-center gap-3">
          <span className="shrink-0 w-10 h-10 rounded-2xl flex items-center justify-center text-white" style={{ background: "linear-gradient(135deg,#1B2A4A,#2D4373)" }}>
            <ClipboardPaste size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-[15.5px] text-ink leading-tight">Requirement</p>
            <p className="text-[12px] text-ink/50 font-medium leading-snug">Paste the buyer's message. We'll fill the form for you.</p>
          </div>
          <button
            type="button"
            onClick={paste}
            className="rip shrink-0 h-10 px-3.5 rounded-xl text-white font-bold text-[13.5px] inline-flex items-center gap-1.5 active:scale-95 transition shadow-[0_10px_20px_-12px_rgba(138,90,18,0.9)]"
            style={{ background: "linear-gradient(110deg,#A8782A,#C89B3C)" }}
          >
            <ClipboardPaste size={15} /> Paste
          </button>
        </div>

        <div className="relative mt-3">
          <textarea
            ref={box}
            value={value}
            onChange={(e) => {
              setFilled(0);
              onChange(e.target.value);
            }}
            rows={value ? Math.min(9, Math.max(3, value.split("\n").reduce((r, l) => r + Math.max(1, Math.ceil(l.length / 34)), 0))) : 3}
            placeholder={"e.g. Looking for 2BHK flat or plot in Anna Nagar, budget 80L to 1.2 Cr, loan needed. Ramesh 98765 43210"}
            aria-label="Requirement or remarks"
            className="w-full rounded-2xl bg-[#F8F5EF] border border-ink/[0.07] px-3.5 py-3 pr-10 text-[15px] leading-relaxed text-ink outline-none resize-y focus:bg-white focus:border-[#C89B3C] focus:shadow-[0_0_0_4px_rgba(200,155,60,0.14)] transition"
          />
          {value && (
            <button type="button" onClick={() => onChange("")} aria-label="Clear requirement" className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-ink/[0.07] text-ink/55 flex items-center justify-center">
              <X size={14} />
            </button>
          )}
        </div>
        {hint && <p className="mt-2 text-[12.5px] font-semibold text-[#8A5A12]">{hint}</p>}

        {filled > 0 && (
          <p className="mt-2.5 rounded-xl bg-[#E3F1EC] text-[#1F6F5C] px-3 py-2 text-[13px] font-bold flex items-center gap-1.5" role="status">
            <Check size={15} /> Filled {filled} field{filled === 1 ? "" : "s"}. Check them below.
          </p>
        )}

        {offers.length > 0 && !filled && (
          <div className="mt-3 rounded-2xl bg-[#FBF5E8] p-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A8782A] flex items-center gap-1.5"><Sparkles size={13} /> Found in the message</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {offers.map(([k, label, Icon, fmt]) => (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white ring-1 ring-[#C89B3C]/25 pl-2 pr-2.5 h-8 text-[12.5px] font-semibold text-ink max-w-full">
                  <Icon size={13} className="shrink-0 text-[#A8782A]" />
                  <span className="text-ink/45 shrink-0">{label}</span>
                  <span className="truncate">{fmt ? fmt(found[k]) : found[k]}</span>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={fill}
              className="rip mt-3 w-full h-11 rounded-xl bg-ink text-white font-bold text-[14px] inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
            >
              <Sparkles size={16} /> Fill the form
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
