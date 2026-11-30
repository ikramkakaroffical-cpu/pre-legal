# Pre-Legal frontend: Mutual NDA Creator

A Next.js prototype that creates a Common Paper Mutual NDA (Jira **PL-3**).

1. Fill in the form (purpose, dates, terms, governing law, both parties).
2. The completed agreement (Cover Page and Standard Terms) updates live beside the form.
3. Download it as a PDF (through the browser's print window, "Save as PDF") or as a Markdown file.

## Run it

```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:3000.

## Test it

```bash
npm test             # unit tests for the document builder (Vitest)
npm run test:e2e     # browser checks in Chromium (Playwright); starts the dev server itself
```

The first time, install the browser with `npx playwright install chromium`.
The browser checks save screenshots and a sample PDF in `test-results/`.

## How it works

- `src/app/page.tsx` reads the Standard Terms from `../templates/Mutual-NDA.md` at build time.
- `src/lib/nda.ts` turns the form answers into the full agreement as Markdown. User text is escaped, so it always shows exactly as typed.
- `src/components/NdaBuilder.tsx` holds the form state, shows the preview, and handles downloads.
- `src/components/NdaForm.tsx` is the form.

Because the templates live outside `frontend/`, build from inside this repo (the `templates` folder must sit next to `frontend`).
