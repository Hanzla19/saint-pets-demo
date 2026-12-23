# Browser checks

Real-browser checks I used to verify the site: they drive headless Chrome against the real server.

| Script | What it does |
|---|---|
| `journey.mjs` | Acts as a visitor, member and owner: mobile menu, anchors, FAQ, plan selection, the join flow, uploading a real bill photo, the owner working the request, QR image, search, CSV. Fails loudly on any console error or CSP violation. |
| `audit.mjs` | Runs the axe-core accessibility audit on every public and admin page, then checks every page for sideways scrolling at phone width. |
| `home-screenshots.mjs` | Screenshots each homepage section on desktop and phone into `screenshots/`. |
| `hero-3d.mjs` | Renders the 3D hero and moves the pointer to confirm the pets' heads follow it. |

## Run them

```bash
npm run build                      # at the project root (builds the website)
cd browser-checks && npm install
# point at a THROWAWAY database: the script seeds fake members into it
MONGODB_URI="mongodb://127.0.0.1:27017/browser_checks" ./run.sh journey.mjs
# macOS / Windows: tell it where Chrome is, e.g.
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" MONGODB_URI=... ./run.sh audit.mjs
```

Never point `MONGODB_URI` at your live database. These checks run the server with Stripe unconfigured, so they stop at the
"Pay securely" step (they assert the friendly error message) and cannot make a real payment.
