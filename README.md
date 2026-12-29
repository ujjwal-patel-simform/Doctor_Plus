# Doctor+

Clinic app: Angular client, Express API, JSON file storage. Needs Node 20.19 or later.

Before the first start, create `server/.env` (not in git) with the password that new Users get:

```sh
STARTING_PASSWORD=choose-your-own
```

The app will not start without it. Outside production, a start with no Users creates `admin`,
`manager` and `meera` with this password, holding the Admin, Manager and Doctor Roles. Changing it
later does not change existing Users.
Set `NODE_ENV=production` on a live server: no Users are created there, and the session cookie
needs HTTPS.

```sh
npm install
npm run dev      # API on :3000, app on http://localhost:4200
npm test
npm run lint
npm run typecheck
npm run build
```

| Folder | Contents |
| --- | --- |
| `client/` | Angular app. Theme tokens are in `src/styles/_tokens.scss`. |
| `server/src/` | `routes` → `controllers` → `services` → `repositories` |
| `server/data/` | One JSON file per table, created on first start. Not in git. |
| `docs/` | POC, decisions (`adr/`) and tickets |

## Data

- Add a table in `server/src/repositories/seed.ts`.
- To change several tables together, use `store.transaction()`. All the changes are saved, or none.
- If the server dies or the disk fails partway through such a save, it is finished on the next request or start. Do not delete `.journal.json`.
- Run only **one** server on a data folder. `.lock` stops a second one.
- A table file that disappears is not recreated: the server refuses to start until it is restored.
- A Doctor's logo is a file of its own, `logo-<user id>`, beside the tables.
- `server/data` is not backed up by anything. Stop the server before copying it.

## Adding an API route

Add it in `server/src/app.ts` after `requireSession`, so that it needs a session. If it needs a
right too, add `requireRight()` from `server/src/middleware/require-right.ts`, or ask `may()` from
`server/src/services/rights.ts`.

Check every input with `validate()` from `server/src/middleware/validate.ts`, and read the values from `res.locals.input`.
