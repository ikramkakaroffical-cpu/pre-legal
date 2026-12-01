# pre-legal
A platform for drafting common legal agreements

## Status

🚧 **This project is in progress.** It is expected to be completed within one week (target date: **December 7, 2026**).

## Run it

You need [Docker](https://www.docker.com/) running, and a `.env` file in the project root containing `CLAUDE_API_KEY=your-key` (no quotes).

| System  | Start                                                         | Stop                                                         |
| ------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| Windows | `powershell -ExecutionPolicy Bypass -File scripts\start-windows.ps1` | `powershell -ExecutionPolicy Bypass -File scripts\stop-windows.ps1` |
| Mac     | `scripts/start-mac.sh`                                        | `scripts/stop-mac.sh`                                        |
| Linux   | `scripts/start-linux.sh`                                      | `scripts/stop-linux.sh`                                      |

Then open http://localhost:8000. Sign in with any email and password (the login is a placeholder for now).

The database is temporary: it is created empty every time the app starts.

## How it fits together

- `frontend/`: Next.js app, built into static files (`npm run build` writes `frontend/out/`).
- `backend/`: FastAPI app (a uv project). It serves `/api/*` and the built frontend, and creates the SQLite database on startup.
- `templates/`: the Common Paper legal templates.
- `Dockerfile`: builds the frontend, then packages it with the backend into one container.

## Develop and test

```bash
# Frontend (from frontend/)
npm install
npm run dev          # live-reloading dev server at http://localhost:3000
npm test             # unit tests
npm run test:e2e     # browser tests (first time: npx playwright install chromium)

# Backend (from backend/)
uv sync
uv run pytest
uv run uvicorn app.main:app --reload --port 8000   # serves ../frontend/out after `npm run build`
```

To run the browser tests against the Docker container instead of the dev server, start the container and set `E2E_BASE_URL=http://localhost:8000` before `npm run test:e2e`.
