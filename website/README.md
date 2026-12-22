# Store Signal website

The product site and a **live demo** of the head office page, for Vercel.

- `/` is the product page (React, Tailwind CSS 4, Motion).
- `/demo/` is the real head office page from `static/dashboard`, built in preview mode: the app's services run on the invented 120-store chain in the visitor's browser, with no Jira, no AI and no network calls. A small bar says it is a demo.

The hero map imports `src/data/sample.js`, so the stores and the 34 stores holding batch BE-203 are the app's own sample data. Media in `public/media` are the README pictures, with the GIFs converted to MP4.

## Run it

```sh
cd website
npm install
npm run dev            # product page on http://localhost:5180
npm run build          # product page + live demo in dist/
npm run preview        # serve dist/ on http://localhost:4174 (the demo is at /demo/)
```

`npm run build` also installs and builds `static/dashboard` in preview mode (`scripts/build-demo.mjs`).

## Deploy on Vercel

1. Import the repository on vercel.com.
2. **Root Directory:** `website`. Keep "Include files outside the root directory" on (the build reads `../static/dashboard` and `../src`).
3. Framework preset: Vite. The rest comes from `vercel.json`.
4. Deploy.

Nothing outside `website/` is changed by this folder.
