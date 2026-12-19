# The Standing Table

A food journal and intake tracker: one page (`index.html`), Supabase for data, hosted on Vercel.

## Editing

`index.html` is the source. It runs as-is in a browser: React's development build, with the
JSX compiled in the page by Babel. That's handy for trying a change, but slow to load on a phone.

## Building

```bash
npm install
npm run build
```

`build.mjs` writes `dist/`. It compiles all the JSX once, with the same Babel version and options
the browser uses, then minifies it into `dist/app.<hash>.js`. It also switches to React's
production build and leaves Babel out. Vercel runs the build on every deploy (see `vercel.json`)
and serves `dist/`.

## Database

The SQL files in `supabase/` are run by hand in the Supabase SQL editor.

`links.sql` (run after `intake.sql`) turns on linked places: a place in your journal and the same
place on your shared lists stay in step (verdicts, "We went", visits, missing details), and meals keep
their restaurant when a visit or place is deleted. Without it, copies stay one-time snapshots.
