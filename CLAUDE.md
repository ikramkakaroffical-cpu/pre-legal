# Pre-Legal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out an AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the templates.json file in the templates directory, included here:

@templates/templates.json

The current implementation is the V1 foundation: a statically exported Next.js frontend served by a FastAPI backend in one Docker container, with a fake (browser-only) login and a temporary SQLite database. The backend exposes `/api/health` and `/api/chat`: the user drafts the Mutual NDA by chatting with Claude, which fills in the document's fields (code in `backend/app/documents/mutual_nda/`).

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