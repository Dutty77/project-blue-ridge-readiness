# Offline, spreadsheet and print binder

## Offline (installed PWA)
- **public/sw.js (v13)**
  - Static assets (`/_next/static`, images) are cache-first.
  - Page loads go to the network first, with a 6 s timeout. Without a connection it serves the saved page, or `/offline.html`, which lists the pages already saved on the phone.
  - Client-side route payloads (RSC) fail offline, so Next does a full load from the cache.
  - `/api` is never touched by the SW.
  - The `warm` message saves a list of pages plus the scripts and styles they reference.
- **lib/offline/idb.ts**: a small IndexedDB wrapper. Database `blue-ridge-readiness`, with stores kv, outbox and responses.
- **lib/offline/net.ts**: wraps `window.fetch` once, imported from the root layout through sw-register.
  - GET `/api/...` responses (me, progress, leaderboard, help, additions, profile, hidden, notes, receipts, photos, data) are saved in IndexedDB and served from there when offline.
  - Household writes (additions incl. jars and meat, profile, hidden, notes, deal got, receipts, photos) get an `x-idempotency-key`. Offline, or on a network error or 502/503/504, they go to the outbox and the call returns 202 with an optimistic row.
  - Removing a queued addition drops it from the outbox.
  - The outbox replays in order on `online`, on tab focus, and every 20 s:
    - 5xx or network failure: retry with backoff (2 s doubling, 5 min max)
    - 401: wait for sign-in
    - other 4xx: drop it and tell the user
- **Server**: `lib/idempotency.ts` stores the first 2xx answer per key (table `idempotency_keys`, pruned after 60 days). A replay returns that answer with `x-idempotent-replay: 1`, so nothing doubles.
- **Progress** (check-offs and counts) now lives in IndexedDB. The old localStorage keys are migrated once.
  - Last write per item wins (as before).
  - Before sending changes that waited, the app reads the server copy. When another member changed the same item meanwhile, the banner says who and which change was kept.
- **Banner** (components/offline-status.tsx):
  - Offline it shows "Offline: your changes are saved on this phone and will sync when you're back online", the number of changes waiting, and the last synced time.
  - It also shows conflict notes and refused-change notes.
- **Warm-up**: a few seconds after a signed-in online visit (once a day per household), the app saves every household page and its data, and asks for persistent storage (`navigator.storage.persist()`).
- **Power planner**: the plan math already ran on the phone. Its profile read is now cached, so it works offline.

### Limits
- **iOS Safari** can clear site data after about 7 days without use, and it ignores or limits `persist()`. Mitigation: the install page tells people to add the app to the home screen and open it online about once a week. Changes still waiting to sync exist only on that phone.
- **New phones**: a page never opened online on that phone isn't available offline (it gets the offline help page instead). Warm-up covers all household pages after sign-in.
- **Queued jar/meat entries** show "waiting to sync" and only change plan counts once the server processes them. A queued entry can't be edited until it syncs (it can be removed).
- **Queued photos** (receipts, shelf photos) take phone storage until they sync.
- **Spreadsheet download and upload** need a connection. The binder prints offline.
- **First sign-in** needs a connection. Once signed in, the session works offline.

## Spreadsheet
- **Download** (`inventory.xlsx`, built with exceljs 4.4.0, MIT):
  - A Read me sheet.
  - One sheet per section: Food, Weekly, Health, Gear, Power, Defense, Livestock (when present), Jars & meat, Seed bank (when present).
  - Read-only Purchases, Added items and Removed sheets.
  - Columns: Key (hidden), Section, Category, Item, Unit, Target, Have, Still need, Price, Store, Notes. Have and Price have number validation.
  - `?format=classic` returns the old single Inventory sheet.
  - `inventory.csv?sheet=edit` gives the same columns as CSV. The old CSV views are unchanged.
- **Upload** (`POST /api/households/:id/inventory-upload`, .xlsx or .csv) returns a preview and saves nothing:
  - changes to Have / Notes / Price
  - new rows (no key), which become additions
  - row errors (unknown keys, bad numbers, duplicates, weekly values other than 0/1)
- **Save**: on confirm, the page applies the preview through the normal APIs, so the leaderboard and progress update:
  - progress `setMany`
  - notes `PUT /api/households/:id/notes` (table `item_notes`)
  - additions POST
- exceljs has 7 moderate advisories in transitive dependencies (uuid v3/v5 buffer bounds, glob ignore patterns). Those code paths aren't used.

## Print binder (`/h/:id/binder`)
- **Contents**:
  - cover with household, people and pets
  - emergency contacts form
  - every list, with check boxes and Need / Have / Still need / Notes columns (live counts)
  - power plan summary (worked out on the phone from the saved planner answers)
  - closest 6 stores
  - notes page
- **Printing**: Print everything, Print this section (the other sections are hidden while printing), and Download PDF (the print dialog's Save as PDF).
- **Print CSS**: no nav, a page break per section, 12.5–13 pt type, repeated table headers.
- The existing print views are unchanged.
