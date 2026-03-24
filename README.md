# AOTF Internal Dev Tracker

Independent internal web app for tracking daily features, bugs, assignments, and carry-forwards.

## What This Is

- Standalone app inside tracker folder
- No auth guard
- MongoDB persistence in dedicated collection: internal_dev_worklogs
- Assignees restricted to: pritam, sayantan

## Setup

1. Create env file:

```bash
cp .env.example .env.local
```

2. Set DB URL in .env.local:

```env
TRACKER_MONGODB_URI=mongodb+srv://...
# or reuse project DB var:
# MONGODB_URI=mongodb+srv://...
```

3. Install and run:

```bash
pnpm install
pnpm dev
```

App runs on http://localhost:3060

## API

- GET /api/worklogs?limit=40
- GET /api/worklogs?date=YYYY-MM-DD
- PUT /api/worklogs
