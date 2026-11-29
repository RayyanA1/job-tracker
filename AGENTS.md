# Agent instructions

When the user asks you to update the job tracker with new data, you may bypass the frontend and use the backend APIs directly.

## Git workflow

Do not use Git worktrees unless the user explicitly asks for one.

By default, fetch `origin/main`, create a new branch from it for each change, and open a new pull request against `main`. Use an existing pull request when the user asks to update it.

## Backend layout

Start in `apps/api/src/<domain>/http/` to find a route. For new logic, use the folder that owns it.

- `http/` handles request validation and responses.
- `services/` coordinates workflows. Simple CRUD routes can call a repository directly.
- `persistence/` handles SQL and file storage. `clients/` handles external APIs and network calls.
- `entities/` holds domain rules. Use `parsing/` and `rendering/` for format-specific logic.

`app.ts` wires dependencies together. Add folders as the domain needs them.
