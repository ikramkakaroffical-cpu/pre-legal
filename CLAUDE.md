# Pre-Legal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out an AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the templates.json file in the templates directory, included here:

@templates/templates.json

## Current status

Done and merged to `main`: PL-2 (templates dataset), PL-3 (NDA prototype), PL-4 (V1 foundation), PL-5 (AI chat, PRs #7 and #8), PL-6 (all document types, PR #9). PL-7 (accounts, saved documents, polish) is on branch `PL-7-users-and-polish`. All Jira tickets are then done.

- **Stack:** a statically exported Next.js frontend served by a FastAPI backend in one Docker container, with a temporary SQLite database that is rebuilt empty on every start (users, sessions, drafts).
- **Accounts:**
  - Sign up and sign in at `/signup/` and `/login/`, through `/api/auth/*` (`backend/app/auth.py`, `app/api/auth.py`).
  - Passwords are hashed with scrypt. The session token is in an HttpOnly cookie.
  - The chat endpoints need a signed-in user.
  - On the frontend, `SessionProvider` holds who is signed in, and `AuthGate` protects the app.
- **My documents:**
  - `/api/drafts` (`app/api/drafts.py`) stores each user's drafts. Every user sees only their own.
  - The workspace auto-saves the whole screen after every answer: document type, chat, details and checklist progress. Reopening a draft puts the user back where they left off (`lib/drafts.ts`, `AppShell.tsx`, `Sidebar.tsx`).
- **Disclaimer:** every document carries a "Draft, subject to legal review" notice under its title (`withDraftNotice` in `lib/markdown.ts`). It appears on screen, in the PDF and in the Markdown download.
- **All 11 documents** can be drafted. `templates/document-specs.json` lists them. For each of the 10 non-NDA documents it holds the two parties and the Cover Page fields (question, example, default, optional), grouped into checklist steps. The backend and the frontend both read this file.
- **API:**
  - `/api/health`
  - `/api/select`: finds out which document is needed. It returns `documentId` once chosen. For an unsupported document it explains and suggests the closest one.
  - `/api/chat`: the Mutual NDA, with its own code in `backend/app/documents/mutual_nda/`.
  - `/api/documents/{id}/chat`: every other document, through the shared code in `backend/app/documents/generic/`.
  - The chat endpoints return `reply`, `fields`, `updated` and `confirmed` (fields set or confirmed this turn, including accepted defaults).
  - All Claude calls go through `ask_structured` in `app/llm.py`.
- **Chat screen** (`frontend/src/components/DocumentWorkspace.tsx`):
  - The chat starts by asking which document is needed. After the choice, the earlier messages stay on screen but are not sent, and the document's first question is shown. A "Start over" button goes back to choosing.
  - The document is on the left and the chat on the right, taking about 55% of the width (on phones the chat comes first). Chat text is large and the look is kept clean.
  - The document area is empty ("Enter your information to fill the doc and get yours.") until the first detail is filled in. The download buttons appear only then.
  - Claude asks exactly one question per message, with an example answer, in a fixed order.
  - A checklist above the chat ticks off as answers come in. For the NDA it has 6 steps (`lib/checklist.ts`). For the other documents it has one step per party plus the spec's steps (`lib/documents.ts`).
- **Tests:** backend `uv run pytest`, frontend `npx vitest run`, browser `npx playwright test`. Browser tests mock `/api/chat`, so they never call the real Claude.

## Development process

When instructed to build a feature:

1. Use your Atlassian tools to read the feature instructions from Jira
2. Develop the feature. Do not skip any step from the feature-dev 7 step process
3. Thoroughly test the feature with unit tests and integration tests, and fix any issues
4. Submit a PR using your GitHub tools

## AI design

When writing code to make calls to LLMs, use your llm-call skill to call the `claude-opus-5-5` model with the Anthropic Python SDK.
You should use Structured Outputs so that you can interpret the results and populate fields in the legal document.

There is a CLAUDE_API_KEY in the .env file in the project root.

## Technical design

- The entire project should be packaged into a Docker container.
- The backend should be in backend/ and be a uv project, using FastAPI.
- The frontend should be in frontend/
- The database should use SQLite and be created from scratch each time the Docker container is brought up, allowing for a users table with sign up and sign in.
- Consider statically building the frontend and serving it via FastAPI, if that will work.
- There should be scripts in scripts/ for:

```bash
# Mac
scripts/start-mac.sh    # Start
scripts/stop-mac.sh     # Stop

# Linux
scripts/start-linux.sh
scripts/stop-linux.sh

# Windows
scripts/start-windows.ps1
scripts/stop-windows.ps1
```

Backend available at http://localhost:8000

## Color Scheme

- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)
- Dark Navy: `#032147` (headings)
- Gray Text: `#888888`