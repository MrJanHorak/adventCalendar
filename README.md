# Doorly Advent

Create and share a personalized Advent calendar with 25 doors. Each door can contain a message, poem, image, video, or link; creators can choose themes and decorations and preview every entry before sharing.

## Getting started

Requirements: Node.js 20.9 or later, npm, and a PostgreSQL database.

1. Clone this repository and run `npm install`. Prisma's installation step needs `DATABASE_URL` to be present; configure it first if installation reports that it is missing.
2. Create a `.env` file with:

   ```env
   DATABASE_URL="postgresql://user:password@localhost:5432/advent_calendar"
   NEXTAUTH_URL="http://localhost:3000"
   NEXTAUTH_SECRET="replace-with-a-long-random-secret"
   # Optional when using UploadThing:
   UPLOADTHING_TOKEN=""
   ```

   Generate a secret with `openssl rand -base64 32`. Never commit the `.env` file.
3. Run `npx prisma migrate deploy`, then `npx prisma generate`.
4. Run `npm run dev` and open <http://localhost:3000>.

For a local development database, `npx prisma migrate dev` can apply migrations. Do not use `prisma migrate reset` on a database containing data you want to keep.

## Creating and sharing

1. Create an account and sign in.
2. Create a calendar, choosing a year and an IANA time zone such as `America/New_York` or `UTC`.
3. Add entries to the days you want to share. The editor shows how many are ready.
4. Use **Preview Calendar** to test all doors without recording progress, then copy the share link.

Doors open at midnight in the calendar's chosen time zone on December 1–25 of its chosen year. Past doors remain available after the season. People with the share link can view available entries, so share the link only with intended recipients. Do not put sensitive information in a calendar.

Signed-in visitors' opened doors are associated with their accounts. Guest progress is saved in the same browser and may be lost if browser data is cleared or unavailable; it does not sync across devices.

### Upgrading existing calendars

Apply the database migrations before deploying this version. The season migration assigns each existing calendar its **creation year** and the `UTC` time zone. Owners should open **Edit Details** and check both values, especially for calendars reused in a later year. This can change which doors are accessible. Back up the database before applying migrations and verify the resulting settings before sharing.

The application with the new schema must not be deployed before the migration. On Vercel, `npm run vercel-build` applies migrations as part of the build when a correctly configured database is reachable; confirm the project uses that command. Other environments should run `npx prisma migrate deploy` as a deployment step.

## Checks

- `npm test` runs calendar date and time-zone tests.
- `npx tsc --noEmit` checks TypeScript.
- `npm run lint` runs ESLint.
- `npm run build` generates the Prisma client and builds Next.js.

## Technology

Next.js App Router, TypeScript, React, Tailwind CSS, NextAuth, Prisma, and PostgreSQL. UploadThing is used for optional image uploads. Video embeds support YouTube and Vimeo.
