# v16 — Share cards, /buyerr buyer notes, from → to budgets

**1. Share a property with photo + details (WhatsApp).** The share button on a property page, and a new
"Share photo card on WhatsApp" button in each seller lead (admin), open the phone's share sheet with a
designed 1080×1350 card (photo, price, title, area, size, facing, highlights, your WhatsApp number) plus a
caption with the details and the link. Shared links now look like `/p/<id>` and show a photo preview
(price, area, size) when pasted into WhatsApp. Files: `src/lib/shareProperty.js`, `api/p.js`, `vercel.json`.

**2. `/buyerr` (hidden).** Quick buyer notes: name, mobile, area, property (Land / House / Flat / ...),
budget from → to, Excellent / Good / Normal customer, optional purpose, loan, timeline and notes.
Edit and delete on every note; "To dashboard" copies a note into the main Buyers CRM (priority 5/4/3 from the
customer remark, area, budget and a remark are filled in). Saves on the phone first, syncs to a new
`BuyerNotes` sheet. Files: `src/pages/BuyerNotes.jsx`, `src/lib/buyerNotes.js`, `apps-script/Code.gs`.

**3. Budget everywhere is now From → To.** Many exact steps (₹5L ... ₹50Cr), quick range buttons, or type an
exact amount. Used on the buyer form, seller form, admin lead editor and /buyerr. Old saved values still work.
The gallery price filter has finer steps and bands up to ₹5Cr+. Files: `src/lib/budget.js`,
`src/components/common/BudgetRange.jsx`, `src/lib/insights.js`, `src/lib/gallery.js`.

# v3 — Admin "Broadcast" tab (bulk WhatsApp messages)

New tab in the admin dashboard: Overview · Today · Sellers · Buyers · Mediators · Matches · **Broadcast** · Published listings.

1. **Who** — Everyone / Buyers / Sellers / Mediators, then filter by Stage, Area, lead heat (Hot/Warm/Cold), property type, "registered in last 7/30/90 days", or search. Duplicate phone numbers are merged; closed leads are skipped by default.
2. **What** — starter templates + your own saved templates. Fields filled per person: {{first_name}} {{name}} {{area}} {{property_type}} {{budget}} {{sender}} and (from your Dispatch Console) {{greeting}} {{date}} {{time}}. Live WhatsApp-style preview.
3. **Send** — one big button: opens WhatsApp with the personalised message ready, you tap Send, come back, tap again. Progress bar, per-person Send / undo, tick/untick anyone.

Safety: people who already got the same message in the last 7 days are un-ticked automatically; warns above 40 recipients; optionally moves "New" leads to "Contacted" after sending.
Also: Copy numbers, Download CSV, and "Dispatch Console files" (numbers.json + message.txt in your console's format).

Files: src/lib/broadcast.js (new), src/components/admin/BroadcastBoard.jsx (new), src/pages/AdminDashboard.jsx (tab + shortcut added).
Verified: npm run build OK, no new lint warnings, tested end-to-end in a browser (desktop + mobile) with mock leads.

## v17 — /buyerr project headings + richer WhatsApp share
- /buyerr: buyers sit under collapsible project headings (e.g. Rukmani project, Kanmani project).
  Create, rename (merges if the name exists) and delete headings (buyers move to "No project").
  "+" on a heading adds a buyer straight into it. Search matches project name, customer name, area, number.
- Share: one WhatsApp text message; its property link makes WhatsApp show the photo as a big preview on top, details below. Works on phone, WhatsApp Web and desktop.
- Share: caption now has a headline, price per sq.ft, highlights, the property link AND the full gallery link,
  plus the business tagline. The photo card footer shows the gallery address. The card is prepared in the
  background so the share sheet opens instantly, and the caption is also copied to the clipboard.
- Gallery: every property tile has a Share button.
- Apps Script: BuyerNotes sheet gets a "project" column (added automatically). Redeploy Code.gs as a New version.

## v18 — /buyerr: send properties to a buyer
- Each buyer card has "Send property details": pick one or more gallery properties
  (best matches by area, type and budget first, or All, with search) and send them on WhatsApp
  straight to the buyer's number. Each property goes as its own message with the photo preview,
  details and links; "Send next" walks through the rest.
- The Add buyer form has "Save & send property to this buyer".
- Properties already sent to a buyer show "Sent <date>" (kept on this phone). No Apps Script change.

## v19 — buyers can want several property types
- Property type is multi-select for buyers everywhere: public buyer form (/buyer), /buyerr and the
  admin buyer editor. Saved as "Plot / Land, Villa, Hotel" in the same column — old leads still work,
  no Apps Script change.
- Matching, Matches board, Insights demand, admin filters, broadcast type chips and the
  /buyerr "Send property" best matches all understand several types.

## v20 — voice notes in /buyerr + new customer brochure PDF
- /buyerr: record voice notes for a buyer (up to 3 min each, several per buyer). Saved on the phone at once,
  then uploaded to Cloudinary (plays as mp3 on every phone). Play on the buyer card; delete in Edit.
  "To dashboard" adds the voice note links to the remark.
- Apps Script: BuyerNotes gets a "voiceNotes" column (added automatically). Redeploy Code.gs as a New version.
- Customer PDF redesigned: navy + gold header, price card, cover photo (posters/plans shown whole),
  highlight tiles, two-column details, seller's remark as clear bullet points (emoji removed, ₹ prints),
  WhatsApp + "View photos online" buttons with a QR code, footer with page numbers.
- New dependency: qrcode.

## v21 — /buyerr project dropdown + voice notes on saved buyers
- Project picker is now a dropdown: search projects, see buyer counts, "Create “name”" inside the list.
- "Voice note about this buyer" sits right under name/phone in the form.
- Every saved buyer card has "Add voice note": record, play and delete without opening Edit.

## v22 — /buyerr mobile redesign + paste requirement
- Project picker opens as a full-screen sheet on phones: search, big "Create" button next to the box,
  buyer counts. (Fixes "New project" not working on mobile.)
- "Requirement" box at the top of the form: Paste button (or long-press paste) for the buyer's WhatsApp
  message; it finds mobile, name, area, property types, budget, loan, timeline — "Fill the form" fills them.
- Buyer cards show the requirement in its own box with a Copy button and Read more.
- Phone layout: project names no longer cut off (rename/delete under the ⋮ menu), Call / WhatsApp / Edit /
  Delete as labelled buttons, "Send to main dashboard" full width, labels wrap cleanly, budget "No min".
