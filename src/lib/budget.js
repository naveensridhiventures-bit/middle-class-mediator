// One place for every budget / price choice in the app (buyer form, seller
// form, admin, /buyerr). A budget is now a FROM → TO range picked from many
// exact steps, or typed exactly. It is stored as readable text such as
// "₹30 Lakhs – ₹45 Lakhs", and old saved values ("₹30–50 Lakhs",
// "Above ₹1 Crore") are still understood.

export const LAKH = 100000;
export const CRORE = 10000000;

// Exact steps offered in the From / To lists (rupees).
export const BUDGET_STEPS = [
  ...[5, 8, 10, 12, 15, 18, 20, 22, 25, 28, 30, 32, 35, 38, 40, 42, 45, 48, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95].map((l) => l * LAKH),
  ...[1, 1.1, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.7, 1.75, 1.8, 1.9, 2, 2.25, 2.5, 2.75, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10, 15, 20, 25, 50].map((c) => c * CRORE),
];

const trim = (x) => String(Math.round(x * 100) / 100);

/** 3000000 → "₹30 Lakhs", 15000000 → "₹1.5 Crore" */
export function fmtMoney(n) {
  if (!isFinite(n) || n <= 0) return "";
  if (n >= CRORE) return `₹${trim(n / CRORE)} Crore`;
  if (n >= LAKH) return `₹${trim(n / LAKH)} Lakh${n / LAKH === 1 ? "" : "s"}`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/** Short form for tight spaces: ₹30L, ₹1.5Cr */
export function fmtShort(n) {
  if (!isFinite(n) || n <= 0) return "";
  if (n >= CRORE) return `₹${trim(n / CRORE)}Cr`;
  if (n >= LAKH) return `₹${trim(n / LAKH)}L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/** Indian digit grouping, digits only in → "1,25,00,000" out. */
export function groupDigits(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  const last3 = digits.slice(-3);
  const other = digits.slice(0, -3);
  return other ? `${other.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}` : last3;
}

/** Words for a typed amount, so a missing zero is easy to spot. */
export const amountWords = (n) => fmtMoney(n) || "";

/** {min,max} (rupees, 0 = not set) → stored text. */
export function formatRange(min, max) {
  const lo = Number(min) || 0;
  const hi = Number(max) || 0;
  if (!lo && !hi) return "";
  if (lo && hi) return lo === hi ? fmtMoney(lo) : `${fmtMoney(lo)} – ${fmtMoney(hi)}`;
  if (hi) return `Up to ${fmtMoney(hi)}`;
  return `${fmtMoney(lo)} & above`;
}

function unitValue(num, unit) {
  const u = (unit || "").toLowerCase();
  if (u.startsWith("cr")) return num * CRORE;
  if (u.startsWith("l")) return num * LAKH;
  return num;
}

/**
 * Text → [low, high] in rupees (high may be Infinity), or null if it can't be read.
 * Understands the new format and every older one.
 */
export function parseRange(text) {
  const t = String(text ?? "").replace(/,/g, "").trim();
  if (!t) return null;
  const low = t.toLowerCase();
  const nums = [...low.matchAll(/(\d+(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|l\b)?/g)].map((m) => ({ n: parseFloat(m[1]), u: m[2] || "" }));
  if (!nums.length) return null;
  // "₹30–50 Lakhs": the first figure shares the unit written after the second
  if (nums.length >= 2 && !nums[0].u && nums[1].u) nums[0].u = nums[1].u;
  const a = unitValue(nums[0].n, nums[0].u);
  const b = nums[1] ? unitValue(nums[1].n, nums[1].u) : null;
  if (/^(below|under|up to|upto|less than|max)/.test(low)) return [0, a];
  if (/(above|more than|& above|and above|\+|onwards|plus)/.test(low) && b === null) return [a, Infinity];
  if (b !== null) return [Math.min(a, b), Math.max(a, b)];
  return [a, a];
}

/** Midpoint (or the single figure) used for matching and charts. */
export function rangeMid(r) {
  if (!r) return NaN;
  return r[1] === Infinity ? r[0] : (r[0] + r[1]) / 2;
}

/** The "Budget" a buyer lead is matched on — exact numbers win. */
export const BUDGET_FIELD = "__budget_range__";
