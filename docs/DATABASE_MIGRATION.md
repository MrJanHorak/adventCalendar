# Migrating Doorly Advent's database

This guide is for the calendar season and formatted-text updates in pull request #1. It is written for the person who manages the PostgreSQL database and Vercel deployment. You do not need to perform it from your phone. **Do not merge and deploy the new application until the target database has been migrated.**

## What the migration does

`20261128000000_calendar_season` adds `seasonYear` and `timeZone` to the `Calendar` table. For existing calendars, it sets the year to the calendar's creation year and the time zone to `UTC`. The follow-up migration `20261128000100_entry_content_format` adds an entry format field with a `plain` default, so existing messages keep their current appearance. Neither migration deletes calendars or entries, but the season defaults can change when doors become available. A creator can correct both values under **Edit Details** after deployment.

There is no automatic down migration. Make a verified database backup and know your provider's restore procedure before proceeding. Restoring a backup can also remove changes made after the backup, so coordinate the release with other users.

## Before you begin

1. Identify the PostgreSQL database used by the **production** deployment and the database used by **preview** deployments. In Vercel, check the project's **Settings → Environment Variables** and the environment associated with `DATABASE_URL`. Never paste credentials into a GitHub issue, chat, or screenshot. Use a separate database for testing and previews; a preview that shares production data can modify that data.
2. In the database provider's console, create a backup or confirm a usable point-in-time restore point. If possible, restore a copy to a separate staging database and rehearse there first. Do not continue if you cannot identify the database or verify a backup.
3. On a computer with Node.js 20.19+ (20.x), 22.12+ (22.x), or 24+ and access to the database, check out the pull request branch or a release commit that includes the migration. In a terminal opened in the repository folder, set up the corresponding database connection securely. Prisma reads `DATABASE_URL` from `.env` via `prisma.config.ts`; an existing shell environment variable can override that file. Confirm the actual target before running commands. If the provider requires a direct, non-pooled URL for migrations, use its direct connection string and required SSL settings.
4. Install dependencies **after** configuring `DATABASE_URL`:

   ```bash
   npm ci
   ```

   In PowerShell the same command works. Never commit `.env`.

## Check the migration history

Run:

```bash
npx prisma migrate status
```

On an existing database whose migration history is intact, the output should identify both `20261128000000_calendar_season` and `20261128000100_entry_content_format` as pending (or already applied if a previous rollout completed them). If there are failed migrations, unexpected pending older migrations, no migration history for a database that already has tables, or a schema mismatch, **stop and investigate** before deploying. This repository's older history has been reset, so do not assume it matches your database. In particular, do not use `migrate resolve --applied`, `db push`, or `migrate reset` as a quick fix: marking a migration applied without verifying the schema can hide an inconsistent database. Consult [Prisma's production migration guidance](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/development-and-production) and its [baselining guidance](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/baselining) if the history needs reconciliation.

## Apply and verify

After a successful rehearsal and backup, run the following against the **intended** database as a controlled deployment step:

```bash
npx prisma migrate deploy
npx prisma migrate status
```

`migrate deploy` applies **all pending migrations**, not only this one. Confirm the status reports the database is up to date. If a command fails, stop: do not deploy the new application or repeatedly retry blindly. Record the error without exposing connection credentials, and investigate the migration state and provider logs.

Deploy the application only after the migration succeeds. The repository's `vercel-build` script now builds the app without running migrations. Check **Settings → Build and Deployment → Build Command** for an override or external pipeline that still runs `prisma migrate deploy`, and adjust it so preview and production migrations are deliberate. Existing settings or pipelines may override repository scripts.

After deployment:

1. Sign in as a calendar owner and open **Edit Details** for each existing calendar. Set the intended year and IANA time zone, such as `America/New_York`, then save.
2. Preview a future door as the owner. Open the same shared link in a private browser window: future doors should remain locked, and available doors should open.
3. Check a guest's progress after refreshing the same browser, and verify the calendar around midnight in its chosen time zone.
4. Open an existing plain-text entry and verify that literal asterisks and brackets remain unchanged. Create a formatted entry, test its bold, italic, links and alignment in preview, then verify the same result in the shared view.
5. Check the production logs and repeat key checks with a test calendar. Guest browser progress does not sync between devices.

If the rollout must be stopped, redeploy the previous application version and investigate. Do not assume that redeploying old code reverses the database changes; recovering data or schema may require the provider's backup/restore process. Test any recovery plan on a copy first.


## Account recovery and sign-in protection

The `20261130000000_account_security` migration adds a `User.sessionVersion` column and tables for hashed reset tokens and shared rate limits. It does not modify existing calendar content. Apply it **before deploying** the code that uses it; otherwise sign-in fails. Follow the backup, target verification, and `npx prisma migrate deploy` steps above. Rehearse on a separate Neon branch and keep preview writes away from production. See the README for the required recovery email settings. The Vercel build does not apply the migration.
