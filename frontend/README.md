# Saint Pets frontend (React + Vite + Tailwind)

    npm install
    npm run dev      # http://localhost:5173, proxies /api to http://localhost:5000
    npm test         # 17 tests (UI flows + 3D scene graph)
    npm run build    # production build in dist/

Set `VITE_API_URL` for production (see `.env.example`).
3D (three.js) loads lazily and is skipped for reduced-motion users, low-memory devices, Save-Data and browsers without WebGL; they see a static illustration instead.
