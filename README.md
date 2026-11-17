# Cup By Me

A mobile-first holiday cup design studio for the fictional Café Near Me.

## Run locally

With Node.js 24 or later, run `npm start` in this folder and open <http://127.0.0.1:8147>. There are no packages to install. Google Fonts supplies Handlee and DM Sans when available.

Design a cup, rotate its preview, and submit an entry to save the entrant details and artwork to the local `entries.sqlite` database. Use fictional details when testing. Download exports the flat wrap as a PNG. The artwork editor supports pointer drawing and keyboard placement with the arrow keys and Space.

## Source

- `public/` contains the page, styling, original SVG, and Canvas editor.
- `worker/api.mjs` validates and saves entries.
- `drizzle/` defines the entries database.
- `npm run build` packages the HTML, CSS, JavaScript and artwork into a deployable Worker. The hosted Worker expects a D1 binding named `DB` and the included migration.

The contest copy uses a featured cup design and a café gift card as the fictional prize. For a real campaign, set the final rules and prize, deploy to a customer-accessible HTTPS URL, and point the checkout QR code to that URL.

## Review entries

Entries begin in a private, pending-review state. The form requires entrants to confirm both usage rights and the content rules. Drawings are reviewed as images by a moderator. A rights confirmation is a declaration from the entrant and should be checked where needed before featuring artwork.

- `node review.mjs list` lists local entries and their review status.
- `node review.mjs export ENTRY_ID artwork.png` saves an entry's artwork for review.
- `node review.mjs approve ENTRY_ID` or `node review.mjs reject ENTRY_ID` records a review decision.

These commands use the local SQLite database. A hosted deployment stores entries in D1, where authorized operators can access them through the database tooling. The site has no public gallery or moderation endpoint.
