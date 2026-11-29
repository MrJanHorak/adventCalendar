# Doorly Advent

Create and share a personalized Advent calendar with 25 doors. Each door can contain a message, poem, image, video, or link; creators can choose themes and decorations and preview every entry before sharing.

## Getting started

Requirements: Node.js 20.19+ (20.x), 22.12+ (22.x), or 24+, npm, and a PostgreSQL database.

1. Clone this repository and enter its folder.
2. Create a `.env` file with:

   ```env
   DATABASE_URL="postgresql://user:password@localhost:5432/advent_calendar"
   NEXTAUTH_URL="http://localhost:3000"
   NEXTAUTH_SECRET="replace-with-a-long-random-secret"
   ```

   Generate a secret with `openssl rand -base64 32`. Never commit the `.env` file.
3. Run `npm install`. Prisma requires `DATABASE_URL` during installation.
4. For a new development database, run `npx prisma migrate deploy`, then `npx prisma generate`. For an existing database, follow the migration guide below first.
5. Run `npm run dev` and open <http://localhost:3000>.

For a local development database, `npx prisma migrate dev` can apply migrations. Do not use `prisma migrate reset` on a database containing data you want to keep.

## Creating and sharing

1. Create an account and sign in. New passwords must be at least eight characters and at most 72 UTF-8 bytes (bcrypt's limit); existing passwords remain valid.
2. Create a calendar, choosing a year and an IANA time zone such as `America/New_York` or `UTC`.
3. Add entries to the days you want to share. The editor shows how many are ready. You can copy a saved entry to an empty day or apply one saved day's formatting to other saved days; bulk formatting leaves their content, media, links, and decorations unchanged.
4. Use **Preview Calendar** to test all doors without recording progress, then copy the share link.

New entries support formatted text with bold, italic and inline links using Markdown; existing entries remain plain text unless the creator changes their format. The alignment controls apply to the entire message. Doorly Sans, Serif and Mono fonts are served by the app for consistent appearance; older system-font choices remain available but may vary across devices.

Doors open at midnight in the calendar's chosen time zone on December 1–25 of its chosen year. Past doors remain available after the season. People with the share link can view available entries, so share the link only with intended recipients. Do not put sensitive information in a calendar.

Signed-in visitors' opened doors are associated with their accounts. Guest progress is saved in the same browser and may be lost if browser data is cleared or unavailable; it does not sync across devices.

### Upgrading existing calendars

Follow the [step-by-step database migration guide](docs/DATABASE_MIGRATION.md) before deploying this version. Back up the database, verify the target and migration history, rehearse on a separate database, and apply pending migrations deliberately. Existing calendars are assigned their creation year and UTC; owners should review both settings. The Vercel build script does not run migrations automatically.

## Checks

- `npm test` runs date, authorization, URL validation, and contrast tests.
- `npx tsc --noEmit` checks TypeScript.
- `npm run lint` runs ESLint.
- `npm run build` generates the Prisma client and builds Next.js.

### Isolated browser and migration test

For a fuller local check, install the Playwright browser once, then run:

```bash
npx playwright install chromium
npm run test:e2e
```

This builds the app, starts an in-memory PostgreSQL-compatible test database, and uses dummy accounts. It checks fresh and existing-calendar migrations, signup, editing, formatting, sharing, mobile layout, future-door protection, and account deletion using a disposable test account. It does **not** connect to the `DATABASE_URL` in your `.env` or change your real database. First-time browser installation requires an internet connection. If your system needs extra Linux browser libraries, Playwright will report which ones are missing. This test is useful before deployment but does not replace checking your actual database's migration history or testing your hosting environment. GitHub Actions is configured to run the same checks for pushes and pull requests.

## Technology

Next.js App Router, TypeScript, React, Tailwind CSS, NextAuth, Prisma, and PostgreSQL. Prisma uses its PostgreSQL driver adapter; `DATABASE_URL` is used for the application connection and Prisma CLI. The `@prisma/config` Effect override addresses a dependency advisory and should be reviewed when upgrading Prisma. Images are added with web links. Video embeds support YouTube and Vimeo.
