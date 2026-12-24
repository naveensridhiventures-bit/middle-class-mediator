// Reads a pasted buyer requirement (usually a WhatsApp message) and picks out
// what it can: phone, name, area, property types, budget, purpose, loan, timeline.
// Everything it finds is a suggestion — the admin sees it and taps "Fill".
import { formatRange, LAKH, CRORE } from "./budget";
import { joinTypes } from "./propertyTypes";

const TYPE_RULES = [
  ["Plot / Land", /\b(plots?|lands?|sites?|ground|cents?|acres?|dtcp|layout)\b/i],
  ["Home / Independent House", /\b(independent|individual)\s*(house|home|villa)?\b|\b(house|home|duplex|g\s*\+\s*\d)\b/i],
  ["Apartment / Flat", /\b(flats?|apartments?|\d\s*bhk|bhk)\b/i],
  ["Villa", /\bvillas?\b/i],
  ["Shop / Retail", /\b(shops?|retail|showroom)\b/i],
  ["Office / Commercial Space", /\b(office|commercial|it\s*space|godown|warehouse)\b/i],
  ["Hotel", /\b(hotels?|lodge|resort)\b/i],
  ["Restaurant", /\b(restaurants?|hotel\s*business|mess|cafe)\b/i],
  ["Saloon", /\b(saloon|salon|parlou?r|spa)\b/i],
];

const UNIT = String.raw`(cr(?:ore)?s?|c\b|l(?:akh|akhs|ac|acs|ks?)?\b|k\b)`;
const AMOUNT = new RegExp(String.raw`(?:₹|rs\.?|inr)?\s*(\d+(?:[.,]\d+)?)\s*` + UNIT, "gi");

function toRupees(num, unit) {
  const n = parseFloat(String(num).replace(/,/g, ""));
  const u = unit.toLowerCase();
  if (u.startsWith("c")) return n * CRORE;
  if (u.startsWith("l")) return n * LAKH;
  if (u.startsWith("k")) return n * 1000;
  return n;
}

function findBudget(text) {
  // "50 to 80 lakhs" / "50-80L": the unit sits only on the second number
  const shared = text.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*(cr(?:ore)?s?|l(?:akh|akhs|ac|acs)?)\b/i);
  if (shared) {
    const lo = toRupees(shared[1], shared[3]);
    const hi = toRupees(shared[2], shared[3]);
    if (lo && hi) return formatRange(Math.min(lo, hi), Math.max(lo, hi));
  }
  const found = [];
  let m;
  AMOUNT.lastIndex = 0;
  while ((m = AMOUNT.exec(text))) {
    const v = toRupees(m[1], m[2]);
    if (v >= 1 * LAKH && v <= 500 * CRORE) found.push({ v, at: m.index, raw: m[0] });
  }
  if (!found.length) return "";
  // ignore "per sq.ft" prices
  const real = found.filter((f) => !/sq\.?\s*ft|sqft|per\s/i.test(text.slice(f.at, f.at + f.raw.length + 14)));
  const list = real.length ? real : found;
  if (list.length >= 2) {
    const a = list[0].v;
    const b = list[1].v;
    return formatRange(Math.min(a, b), Math.max(a, b));
  }
  const one = list[0];
  const before = text.slice(Math.max(0, one.at - 18), one.at).toLowerCase();
  const after = text.slice(one.at + one.raw.length, one.at + one.raw.length + 14).toLowerCase();
  if (/above|more than|min(imum)?|from|starting/.test(before) || /^\s*(\+(?!\s*91)|above|and above)/.test(after)) return formatRange(one.v, 0);
  return formatRange(0, one.v); // "budget 80 lakhs" → up to 80 lakhs
}

function findPhone(text) {
  const m = text.replace(/[^\d+\n ]/g, " ").match(/(?:\+?91[\s-]*)?([6-9](?:\s?\d){9})(?!\d)/);
  return m ? m[1].replace(/\s/g, "") : "";
}

function findName(text) {
  const m =
    text.match(/\b(?:name|customer|client|buyer)\s*[:\-–]\s*([A-Za-z][A-Za-z .]{1,30}?)(?=\s*(?:[,\n]|$|\d|ph|mob|contact))/i) ||
    text.match(/\b(?:[Mm]rs?|[Mm]s|[Mm]iss|[Ss]ir|[Mm]adam)\.?\s+([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/);
  return m ? m[1].trim().replace(/\s+/g, " ") : "";
}

function findArea(text, areas) {
  const lower = text.toLowerCase();
  const hit = [...areas].sort((a, b) => b.length - a.length).find((a) => a && lower.includes(a.toLowerCase()));
  if (hit) return hit;
  const m = text.match(/\b(?:location|area|place|locality|in|at|near)\s*[:\-–]?\s*([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/);
  return m && !/^(Chennai|The|A|My|Our)$/.test(m[1]) ? m[1] : "";
}

// Common Chennai localities, so an area is found even if it was never typed before.
const CHENNAI = ["Adyar", "Alandur", "Alwarpet", "Ambattur", "Aminjikarai", "Anna Nagar", "Ashok Nagar", "Avadi", "Besant Nagar", "Chetpet", "Chromepet", "Egmore", "Ekkatuthangal", "Guduvanchery", "Guindy", "Iyyappanthangal", "Injambakkam", "K K Nagar", "KK Nagar", "Kelambakkam", "Kilpauk", "Kodambakkam", "Kolathur", "Kovilambakkam", "Koyambedu", "Madhavaram", "Madipakkam", "Maduravoyal", "Mangadu", "Medavakkam", "Mogappair", "Mylapore", "Nanganallur", "Navalur", "Nungambakkam", "OMR", "ECR", "GST Road", "Padi", "Pallavaram", "Pallikaranai", "Perambur", "Perungalathur", "Perungudi", "Poonamallee", "Porur", "Purasaiwakkam", "Ramapuram", "Red Hills", "Royapettah", "Saidapet", "Selaiyur", "Sholinganallur", "Siruseri", "T Nagar", "T. Nagar", "Tambaram", "Tharamani", "Thiruvanmiyur", "Thoraipakkam", "Tiruvottiyur", "Urapakkam", "Vadapalani", "Valasaravakkam", "Vandalur", "Velachery", "Villivakkam", "Virugambakkam", "Washermanpet", "West Mambalam", "Kundrathur", "Thirumullaivoyal", "Pammal", "Keelkattalai", "Kattupakkam", "Thiruverkadu"];

export function parseRequirement(text, areas = []) {
  const t = String(text || "");
  areas = [...areas, ...CHENNAI];
  const types = TYPE_RULES.filter(([, re]) => re.test(t)).map(([v]) => v);
  // "independent villa" shouldn't also count as a house; restaurants named "hotel business" aren't hotels
  const uniq = types.filter((v) => !(v === "Home / Independent House" && types.includes("Villa") && !/\bhouse|home\b/i.test(t)));
  return {
    phone: findPhone(t),
    name: findName(t),
    location: findArea(t, areas),
    propertyType: joinTypes(uniq),
    budget: findBudget(t),
    purpose: /\binvest(ment|or)?\b|rental income/i.test(t) ? "Investment" : /\bown use|self use|to stay|for living\b/i.test(t) ? "Own Use" : "",
    loan: /\bno loan|without loan|full cash|cash buyer|ready cash\b/i.test(t) ? "No loan" : /\bloan|bank finance|emi\b/i.test(t) ? "Loan needed" : "",
    timeline: /\bimmediate(ly)?|urgent|asap\b/i.test(t) ? "Immediately" : /\b(1|one)\s*month\b/i.test(t) ? "Within 1 Month" : /\b(2|3|two|three)\s*months?\b/i.test(t) ? "Within 3 Months" : "",
  };
}
