# Doctor+

Clinic app: Angular client, Express API, JSON file storage. Needs Node 20.19 or later.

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
- `server/data` is not backed up by anything. Stop the server before copying it.

## Adding an API route

Check every input with `validate()` from `server/src/middleware/validate.ts`, and read the values from `res.locals.input`.
