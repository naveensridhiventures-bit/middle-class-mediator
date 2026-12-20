// A buyer can want several kinds of property ("Plot / Land, Villa, Hotel").
// They are kept in the same text field, joined by ", ", so old single-type
// leads keep working everywhere and nothing changes in the sheet.

/** Marker in a lead editor's field list: show property types as multi-select chips. */
export const MULTI_TYPES = "__multi_types__";

export const splitTypes = (v) =>
  String(v || "")
    .split(/\s*,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

export const joinTypes = (arr) => [...new Set(arr.filter(Boolean))].join(", ");

export function toggleType(value, t) {
  const list = splitTypes(value);
  return joinTypes(list.includes(t) ? list.filter((x) => x !== t) : [...list, t]);
}

/** "Plot / Land, Villa" → "Plot, Villa" */
export const shortTypes = (v) => splitTypes(v).map((t) => t.split(" / ")[0]).join(", ");

export const PROPERTY_TYPE_LIST = ["Home / Independent House", "Apartment / Flat", "Villa", "Plot / Land", "Hotel", "Restaurant", "Saloon", "Shop / Retail", "Office / Commercial Space"];
