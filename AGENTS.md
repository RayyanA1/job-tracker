# Agent instructions

When the user asks you to update the job tracker with new data, you may bypass the frontend and use the backend APIs directly.

## Git workflow

Work in the user's existing checkout on the currently checked-out branch. Do not create additional clones or worktrees.

Before starting work, run `git status --short --branch`. If there are staged, unstaged, or untracked changes, stop and ask the user how to handle them. Wait for their direction before editing files, stashing, committing, or switching branches.

Keep commits on the checked-out branch unless the user directs a branch change. When asked to update an existing PR, use its head branch in this checkout.

## Backend layout

Start in `apps/api/src/<domain>/http/` to find a route. For new logic, use the folder that owns it.

- `http/` handles request validation and responses.
- `services/` coordinates workflows. Simple CRUD routes can call a repository directly.
- `persistence/` handles SQL and file storage. `clients/` handles external APIs and network calls.
- `entities/` holds domain rules. Use `parsing/` and `rendering/` for format-specific logic.

`app.ts` wires dependencies together. Add folders as the domain needs them.
