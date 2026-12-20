import { useId, useMemo, useState } from "react";
import { ArrowRight, ChevronDown, PencilLine, ListFilter } from "lucide-react";
import { BUDGET_STEPS, LAKH, CRORE, fmtMoney, fmtShort, formatRange, parseRange, groupDigits, amountWords } from "../../lib/budget";

// One-tap shortcuts that fill the From / To boxes.
const QUICK = [
  { label: "Under ₹30L", min: 0, max: 30 * LAKH },
  { label: "₹30–50L", min: 30 * LAKH, max: 50 * LAKH },
  { label: "₹50–75L", min: 50 * LAKH, max: 75 * LAKH },
  { label: "₹75L–1Cr", min: 75 * LAKH, max: CRORE },
  { label: "₹1–2Cr", min: CRORE, max: 2 * CRORE },
  { label: "₹2–5Cr", min: 2 * CRORE, max: 5 * CRORE },
  { label: "₹5Cr +", min: 5 * CRORE, max: 0 },
];

function read(value) {
  const r = parseRange(value);
  if (!r) return { min: 0, max: 0 };
  return { min: r[0] || 0, max: r[1] === Infinity ? 0 : r[1] || 0 };
}

const THEMES = {
  wizard: {
    wrap: "mt-7 first:mt-0",
    label: "font-display font-bold text-ink text-[17px] mb-3",
    select: "w-full h-[3.4rem] appearance-none rounded-2xl border border-ink/10 bg-white pl-4 pr-10 text-[15px] font-semibold text-ink outline-none transition focus:border-[color:var(--accent)] focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_16%,transparent)]",
    input: "w-full h-[3.4rem] rounded-2xl border border-ink/10 bg-white pl-9 pr-3 text-[16px] font-semibold text-ink outline-none transition focus:border-[color:var(--accent)] focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_16%,transparent)]",
    mini: "text-[12px] font-bold uppercase tracking-wider text-ink/50 mb-1.5 ml-0.5",
  },
  admin: {
    wrap: "",
    label: "block text-[11px] font-bold uppercase tracking-wider text-ink/55 mb-1.5",
    select: "w-full h-11 appearance-none rounded-xl border border-ink/10 bg-[#F7F5F1] pl-3 pr-9 text-[13.5px] font-semibold text-ink outline-none transition focus:bg-white focus:border-[color:var(--accent)]",
    input: "w-full h-11 rounded-xl border border-ink/10 bg-[#F7F5F1] pl-8 pr-3 text-[14px] font-semibold text-ink outline-none transition focus:bg-white focus:border-[color:var(--accent)]",
    mini: "text-[10px] font-bold uppercase tracking-wider text-ink/45 mb-1 ml-0.5",
  },
};

/**
 * Budget as FROM → TO. Pick exact steps from the two lists, tap a shortcut,
 * or switch to "type exact amount". `value` / `onChange` use the stored text
 * (e.g. "₹30 Lakhs – ₹45 Lakhs"), so it drops in wherever a select was.
 */
export default function BudgetRange({ label = "Budget", value, onChange, required = false, variant = "wizard", hint, className = "" }) {
  const t = THEMES[variant] || THEMES.wizard;
  const id = useId();
  const { min, max } = useMemo(() => read(value), [value]);
  const [exact, setExact] = useState(false);

  // Steps must include whatever is already saved (e.g. a figure typed earlier).
  const steps = useMemo(() => {
    const set = new Set(BUDGET_STEPS);
    if (min) set.add(min);
    if (max) set.add(max);
    return [...set].sort((a, b) => a - b);
  }, [min, max]);

  function emit(lo, hi) {
    let a = Number(lo) || 0;
    let b = Number(hi) || 0;
    if (a && b && a > b) [a, b] = [b, a];
    onChange(formatRange(a, b));
  }

  const summary = formatRange(min, max);
  const quickOn = (q) => q.min === min && q.max === max;

  return (
    <div className={`${t.wrap} ${className}`}>
      {label && (
        <p id={`${id}-l`} className={t.label}>
          {label}
          {required && <span className="text-coral ml-1" aria-hidden="true">*</span>}
        </p>
      )}

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-0.5 px-0.5" role="group" aria-label="Quick budget ranges">
        {QUICK.map((q) => {
          const on = quickOn(q);
          return (
            <button
              key={q.label}
              type="button"
              aria-pressed={on}
              onClick={() => emit(q.min, q.max)}
              className={`rip shrink-0 h-9 px-3.5 rounded-full text-[13px] font-semibold border transition active:scale-95 ${on ? "text-white border-transparent" : "bg-white border-ink/12 text-ink/70 hover:border-ink/30"}`}
              style={on ? { backgroundColor: "var(--accent, #1B2A4A)" } : undefined}
            >
              {q.label}
            </button>
          );
        })}
      </div>

      {!exact ? (
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div>
            <p className={t.mini}>From</p>
            <div className="relative">
              <select aria-labelledby={`${id}-l`} aria-label="Budget from" value={min || ""} onChange={(e) => emit(e.target.value, max)} className={t.select}>
                <option value="">No minimum</option>
                {steps.map((s) => <option key={s} value={s}>{fmtMoney(s)}</option>)}
              </select>
              <ChevronDown size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink/45 pointer-events-none" />
            </div>
          </div>
          <ArrowRight size={18} className="mb-3.5 text-ink/35" aria-hidden="true" />
          <div>
            <p className={t.mini}>To</p>
            <div className="relative">
              <select aria-label="Budget to" value={max || ""} onChange={(e) => emit(min, e.target.value)} className={t.select}>
                <option value="">No limit</option>
                {steps.filter((s) => !min || s >= min).map((s) => <option key={s} value={s}>{fmtMoney(s)}</option>)}
              </select>
              <ChevronDown size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink/45 pointer-events-none" />
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-start gap-2">
          {[["From", min, (v) => emit(v, max)], ["To", max, (v) => emit(min, v)]].map(([name, val, set], i) => (
            <div key={name} className={i === 1 ? "col-start-3" : ""}>
              <p className={t.mini}>{name} (exact ₹)</p>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-ink/45 pointer-events-none">₹</span>
                <input
                  inputMode="numeric"
                  aria-label={`Budget ${name.toLowerCase()} exact amount`}
                  placeholder={i === 0 ? "e.g. 32,50,000" : "e.g. 45,00,000"}
                  value={groupDigits(val)}
                  onChange={(e) => set(e.target.value.replace(/\D/g, ""))}
                  className={t.input}
                />
              </div>
              <p className="text-[11.5px] text-[color:var(--accent,#1B2A4A)] font-semibold mt-1 ml-0.5 min-h-[1rem]">{amountWords(val)}</p>
            </div>
          ))}
          <ArrowRight size={18} className="mt-[2.1rem] text-ink/35 col-start-2 row-start-1" aria-hidden="true" />
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-3">
        <button type="button" onClick={() => setExact((v) => !v)} className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-ink/60 hover:text-ink transition">
          {exact ? <ListFilter size={14} /> : <PencilLine size={14} />}
          {exact ? "Pick from the list" : "Type an exact amount"}
        </button>
        {summary && (
          <button type="button" onClick={() => onChange("")} className="text-[12.5px] font-semibold text-ink/45 hover:text-coral transition">Clear</button>
        )}
      </div>

      <div
        className={`mt-2.5 rounded-2xl px-4 py-2.5 text-[14px] font-bold flex items-center justify-between gap-2 transition-colors ${summary ? "text-ink" : "text-ink/40 font-medium"}`}
        style={{ backgroundColor: summary ? "color-mix(in srgb, var(--accent, #C89B3C) 12%, white)" : "#F4F1EA" }}
        aria-live="polite"
      >
        <span>{summary || "Choose a range above"}</span>
        {min > 0 && max > 0 && <span className="text-[12px] font-semibold text-ink/50">{fmtShort(min)} → {fmtShort(max)}</span>}
      </div>
      {hint && <p className="text-[11px] text-ink/45 mt-1.5 leading-snug">{hint}</p>}
    </div>
  );
}
