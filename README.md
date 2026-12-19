# Waymark — personal job application tracker

React + Node.js + Postgres in an npm workspace. Start with a company and role, then track answers, your CV reference, next actions, and interview preparation.

## Development

Use Node.js 24+ and run `npm ci` once. For PostgreSQL, set `DATABASE_URL` in the root `.env` to use your local database, or start the existing Compose database with `docker compose up -d --wait db`.

From the repository root, run each command in its own terminal:

```sh
npm run dev:api
```

```sh
npm run dev:web
```

Open http://localhost:5173. Vite reloads frontend edits and proxies API requests to port 3001. The API watcher restarts Express when backend files change. If switching from the full Docker stack, run `docker compose stop web app` first to free both ports.

## Run everything with Docker

Run `npm start` (or `docker compose up --build -d --wait`) and open http://localhost:5173. The web container serves the built frontend and proxies API requests to Express. Use `npm stop` to stop the stack. The PostgreSQL and PDF volumes survive `docker compose down`; adding `-v` deletes them.

## Repository commands

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run format
```

## Daily workflow

- Add an application using just company and role. Open it by clicking its company/role in the list.
- Edit details, rate it (click the same star again to clear), record a filename/version/link for your CV, and add submitted questions and answers.
- Add named interview stages with dates, statuses, summaries, and multiline notes. Use the up/down controls to reorder them. Choose the current stage independently of the overall application status.
- Round numbers follow stage order. Leave total rounds empty until known; the total must be at least the number of stages you have added.
- Set one optional next action and due date. Save changes explicitly. Leaving an unsaved detail screen prompts before discarding.
- Search company/role, filter overall status, and sort by rating or next action date. Unrated applications and undated actions sort last.

## Layout and conventions

- `apps/web/src/App.tsx`: composes the shell, pages, and add dialog.
- `apps/web/src/components`: shared UI components with adjacent CSS (shell, cards, fields, badges, ratings, headings, feedback).
- `apps/web/src/pages`: list page, add dialog, and detail page with opportunity, questions, interview stages, and sidebar sections. Page/section styles live beside their components.
- `apps/web/src/hooks/useApplicationTracker.ts`: application loading, draft edits, saves, and unsaved-change protection.
- `apps/web/src/api`: typed application API methods and the shared fetch client.
- `apps/web/src/styles`: only shared global defaults and control/utility styles.
- `apps/api/src/index.ts`: database initialization and server lifecycle.
- `apps/api/src/app.ts`: Express composition, API routing and dependency wiring. Shared HTTP helpers live in `apps/api/src/http`.
- `apps/api/src/health/routes.ts`: database-backed health endpoint.
- `apps/api/src/applications`: application routes and validation in `http/`, with Postgres queries in `persistence/`.
- `apps/api/src/cvs`: CV request handling in `http/`, workflows in `services/`, profile rules in `entities/`, and storage in `persistence/`. External integrations live in `clients/`, with separate parsing and PDF rendering folders.
- `apps/api/src/db`: database pool creation and schema initialization.
- `packages/shared`: shared TypeScript models, Zod validation, and workflow tests.
- `compose.yaml`: frontend, API, and Postgres 17, health checks, persistent volume.

Reuses the Node Starter's ES modules, TypeScript, Pino logger implementation, Vitest testing convention, and Prettier/ESLint configurations. ESLint also checks API import boundaries between HTTP, services, and persistence.

The API creates its initial `applications` table on startup. Each application is one validated JSONB document; questions and ordered stages are saved atomically with it. Metadata lives in typed UUID and timestamp columns. This keeps v1 compact while leaving room for later migrations and normalized tables.

`DATABASE_URL` and `PORT` may be supplied as process environment variables for a different database/API port. The development defaults match Compose; production Compose injects its internal database URL. The Node server loads the root `.env` when present.

This version is a personal local app with no authentication. Docker publishes only to localhost; its database credentials are for local development. Use authentication and private networking before hosting beyond your machine. Changes from concurrent editors use last-save-wins.

Out of scope: transcripts, reminders, and Kanban.

## Persistence verification

With the Docker app running, execute `node scripts/verify-persistence.mjs`. It creates a disposable record, saves all core fields, recreates the containers, compares every field, and removes only its own test record. This briefly interrupts the local app.

## CV library and creator

1. On first access, the API imports your existing private `.cv-data/local/profile.json` into PostgreSQL. For a fresh installation, fill in a copy of `cv-profile.template.json` at that path before opening CV Profile, or start with the blank template. Subsequent reads and accepted facts use the database. After verifying the import, you can remove the private JSON file.
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`. Restart the tracker after changing the file. `GEMINI_MODEL` optionally selects the CV drafting model. URL imports use Gemini 3.1 Flash-Lite by default. Set `GEMINI_POSTING_MODEL` to override it with a compatible structured-output model.
3. Open **CV Library** or **Create CV** on an application. Read the job URL or paste a description, check the job details, then generate a draft. Review its PDF and source facts before saving. Generated CVs fit one A4 page. The creator drops less relevant details to fit and asks you to shorten the profile if the core sections take more than a page. Use the application’s CV selector to attach a specific version.
4. To keep a PDF you already have, use **Import an existing CV** in the library.

Generation sends the job description and profile facts needed for tailoring to Gemini. Contact fields are filled in locally. The JSON profile and PDFs are private local files and are excluded from Git and Docker builds. In development, PDFs live in `.cv-data/local/pdfs/`. In Compose, the app reads the same JSON profile through a bind mount and stores PDFs in the `cv_pdfs` volume. The existing Postgres volume stores CV versions and application links. Back up the profile, the PDF directory or volume, and Postgres together to preserve the library. The app still uses one local owner, with owner-scoped records ready for authenticated identities later.

## Dashboard and opportunities

Open the dashboard at `/`. Add a role manually or use **Read posting** with the existing Gemini configuration. Opportunities and submitted applications share one record so the job description, attached CV, answers and notes survive status changes. Use **Application status** on the record and save to move between views. The original **Add application** flow still defaults to Applied. Filter Opportunities by Dismissed or Expired to revisit archived listings.

**Career goals** stores your search preferences and private application notes. Before the first save, optional defaults come from `.cv-data/local/career.json` using the fields in `packages/shared/src/career.ts`. Saved preferences live in PostgreSQL. The dashboard orders open roles by priority title substring, rating and latest update. Other preferences are for reference. Use Discover for scheduled searches and listing checks. **My profile** edits the CV source facts separately.

## Discover

Open **Discover** and choose **Run search**. The watchlist starts with PostHog, Grafana Labs and Canonical. Add public HTTPS employer careers pages, Ashby, Greenhouse or Lever board links. The dashboard flags new strong matches. **Mark all read** clears those alerts. Shortlisting or dismissing updates the same record in Opportunities.

Daily runs are opt-in under **Discover → Settings**. While the API is running it checks at startup and every 15 minutes for a search due 24 hours after the last start, including manual runs. **History** shows the latest 30 runs and records incomplete scans and errors. A complete employer feed can expire a missing Discovered role. A failed or partial page scan cannot expire it. Shortlisted and preparing records retain their status.

Web discovery uses Gemini with Google Search and checks funding claims against dated announcements or the FinSMEs index. Funding radar defaults to 90 days and prioritises companies with matching openings. A funding report alone does not generate an application. Website discovery depends on publicly readable pages. Custom sites are sampled up to eight linked job pages per company. JavaScript-only and blocked pages can be missed. Industry, size and minimum funding guide the search. Dates and funding stages are checked against the source.

Set `GEMINI_API_KEY` in the root .env for web discovery and AI assessment. `GEMINI_DISCOVERY_MODEL` overrides the discovery model. Web search sends role titles, location, work mode and funding criteria. Assessment sends career notes, profile background and experience, plus listing details. These requests may incur provider charges. By default each run attempts two search requests and assesses up to 12 roles in batches of five. Unchanged rejected assessments are cached for 14 days. Disable both Gemini options for title-only board searches without AI alerts. Confirm eligibility and application details on the employer site.

With local PostgreSQL running, `node --import tsx scripts/verify-discovery.mjs` exercises scheduling, storage and status changes in a temporary schema inside a rolled-back transaction.
