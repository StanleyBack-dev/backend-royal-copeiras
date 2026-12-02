# Operations

How to keep the Royal Copeiras API running: delivery, routines, alerts, backup
and what to do when something fails.

## From a commit to production

1. A pull request runs CI: `commits`, `format`, `lint`, `typecheck`, `test`
   (with PostgreSQL), `build` and `schema`.
2. Merged into `master`, CI runs again on the push.
3. **Deploy Backend to Vercel** runs the pending migrations, deploys, and only
   passes when the new commit answers from the migrated database.
4. **Release** opens or updates the `chore: release x.y.z` pull request.
   Merging it creates the tag and the GitHub Release.

Vercel does not deploy by itself (`vercel.json`). Deploy the backend before the
frontend when the frontend depends on it.

Migrations run before the new code: for a moment the old code uses the new
schema. Add first; remove in a later deploy.

`GET /` answers the version, commit and deploy time in production.

## Secrets

| Where             | Names                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| GitHub → Actions  | `DB_*`, `BETA_DB_*`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `API_URL`, `CRON_SECRET`, `RELEASE_PLEASE_TOKEN`, `SONAR_TOKEN` |
| Vercel Production | the variables of `.env.example`, with the production values                                                                                |

- `CRON_SECRET` must be the same in both. A new value on Vercel only applies to
  the next deploy.
- `RELEASE_PLEASE_TOKEN` is a personal fine-grained token and **expires**.
  Without it the release pull request is created, but CI does not start on it.
- `SONAR_TOKEN` is a token of SonarQube Cloud (My Account → Security), used by
  `.github/workflows/sonar.yml`. The analysis is not a required check yet.
- **Leaked secret:** create a new one, update it everywhere above, deploy, and
  revoke the old one. A new `JWT_*` ends every session.

## Protected branches

`.github/rulesets/master.json` is the ruleset of `master` and `beta`: changes
only through a pull request, up to date and with every CI job green, no
deletion and no rewritten history. The administrator may bypass it.

The file is applied by hand, after a change to it is merged:

```bash
id=$(gh api repos/{owner}/{repo}/rulesets --jq '.[] | select(.name == "master rules") | .id')
gh api -X PUT "repos/{owner}/{repo}/rulesets/$id" --input .github/rulesets/master.json
```

When a CI job is renamed, added or removed, change both files together (CI
checks it) and apply the ruleset right before merging. Until then GitHub waits
for the old name.

Never approve CI for a pull request of somebody you don't know without reading
it: the workflows of a fork run on the same infrastructure.

## Scheduled routines

`.github/workflows/routines.yml` calls the internal routes with
`Authorization: Bearer $CRON_SECRET`.

| Asked for        | Route                                   | What it does                                                                 |
| ---------------- | --------------------------------------- | ---------------------------------------------------------------------------- |
| Every 15 min     | `POST /internal/maintenance/signatures` | Cancels envelopes, repeats webhook events and asks Assinafy about the others |
| 03:37 (Brasília) | `POST /internal/maintenance/cleanup`    | Deletes data past its retention                                              |

GitHub may run them hours late: nothing depends on the exact time. In a public
repository it also turns schedules off after 60 days without activity (Actions
→ Routines → Enable). To run now: **Actions → Routines → Run workflow**.

The answer holds counts only, because the logs are public.

By hand only, **Actions → Conclude envelope** concludes a pending contract by an
envelope that is not its latest one. Without `apply` it only reports; apply after
checking at Assinafy that the document is the one of the contract.

## Data retention (LGPD)

| Data                               | Kept for                     |
| ---------------------------------- | ---------------------------- |
| Processed signature webhooks       | 30 days                      |
| Webhooks that were never processed | 90 days                      |
| Idempotency keys                   | Until they expire (24 hours) |

## Alerts

A failed deploy, beta migration or routine e-mails every active `ADMIN_MASTER`
through `POST /internal/alerts/workflow-failed`. The routine only does it when
it starts failing. If the API itself is down, GitHub's own e-mail remains.

## Backup and restore (Neon)

Neon keeps the database history (_point-in-time restore_). The window depends
on the plan: check **Project → Settings**.

1. **Branches → Create branch**, from the production branch, with **Past data**
   and the moment you want.
2. Check the data there before touching production.
3. To bring production back, use **Restore** on the production branch with that
   moment. Neon keeps the previous state as a backup branch.
4. If it went back to before a migration, run `npm run migration:run:prod`
   with the production variables, or run the last deploy again.

A copy outside Neon, monthly: `pg_dump` with the **direct** connection string
(without `-pooler`). The file holds personal data: keep it private, never in
the repository nor as a GitHub Actions artifact.

## When something goes wrong

- **The deploy failed before "Deploy to Vercel":** production still runs the
  previous version. Fix and merge again. Migrations already run stay.
- **The smoke test failed:** the new version may be live and broken. In Vercel,
  **Deployments → the previous one → ⋮ → Instant Rollback** brings the old code
  back at once. From then on new deploys **do not go live** (and the smoke test
  fails) until the rollback is undone: **Manage → promote a deployment**. Do not
  revert the migration: it was made to work with the old code.
- **The routine failed with 401:** `CRON_SECRET` differs between GitHub and
  Vercel, or Vercel was not deployed after it changed.
- **The routine failed with `gaveUp` above zero:** something ran out of
  attempts. Look at `last_error` in `tb_signature_cancellations` and
  `tb_signature_webhook_events` with `status = 'FAILED'`.
- **A release pull request waits for checks:** `RELEASE_PLEASE_TOKEN` expired.
