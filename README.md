# Afterglow

A personal library for games, anime, movies, and web series. Search supported catalogs, track your progress and ratings, and keep each account's collection private in MongoDB.

## Requirements

- Node.js 20.19 or newer
- Docker Desktop with Docker Compose

## Get started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start MongoDB:

   ```bash
   docker compose up -d
   ```

3. Copy `.env.example` to `.env.local` and configure the required authentication values:

   - Set `APP_ORIGIN` to the app's canonical origin. Passkeys require the same origin and HTTPS outside localhost.
   - For Gmail SMTP, keep `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, and `SMTP_SECURE=false`; set `SMTP_USER` to your full Gmail address, `SMTP_FROM` to your sender address, and `SMTP_PASSWORD` to a Google App Password. Google requires 2-Step Verification to create an App Password. Do not use or share your regular Google password.
   - Create Google reCAPTCHA v2 checkbox keys for the app's host, then set `NEXT_PUBLIC_RECAPTCHA_V2_SITE_KEY` and `RECAPTCHA_V2_SECRET_KEY`. The site key is public; keep the secret only in `.env.local` or your deployment's secret store.
   - Add `TMDB_BEARER_TOKEN` or `TMDB_API_KEY` if you want movie catalog search.

4. Start the app:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

MongoDB stores its data in the persistent `mongo-data` Docker volume. `docker compose down` stops MongoDB without deleting your library; avoid `docker compose down -v` unless you intend to remove the data.

Authentication is implemented in the app and stored in MongoDB: email magic links create/verify accounts, passkeys use the WebAuthn standard through the `@simplewebauthn` libraries, and database-backed HTTP-only sessions protect pages and APIs. Google reCAPTCHA v2 is verified server-side before email-link and passkey sign-in. There is no hosted authentication provider. Auth records use dedicated `auth_*` collections; any unused collections from the previous auth setup are left untouched.

Existing library rows created before authentication have no owner. To preserve them, set `LEGACY_LIBRARY_OWNER_EMAIL` to the email address of the account that should own those rows before that account signs in. Only that verified account can claim them; otherwise the legacy rows remain inaccessible until imported into the intended account.

## Features

- Search anime from AniList, games from the Steam Store, movies from TMDB, and web series from TVmaze.
- Add titles from a catalog or create a manual entry.
- Track planned, active, completed, paused, and dropped titles.
- Track episode or game progress, ratings, favorites, platforms, playtime, completion dates, and personal notes.
- Search across titles, genres, platforms, and notes; filter by type, status, or favorites; sort and switch between grid and list views.
- Sign in with email magic links or passkeys protected by Google reCAPTCHA v2.
- Personalize your profile with a curated avatar and cover image, and manage passkey sign-in and sign-out from its account settings.
- Navigate a dedicated overview, all-library, games, anime, movies, web series, and discovery page from the persistent sidebar.
- Explore collection insights, including completion rate, time invested, and frequently logged genres.
- Explore a Three.js ambient world with pointer-reactive particles, scroll parallax, click ripples, and 3D-tilting cards; use the custom sci-fi cursor on mouse devices, with native cursors retained for touch and reduced-motion preferences.
- Pick a random planned or in-progress title, or export the full library as JSON/CSV and restore a validated backup without replacing existing entries.
- Keep catalog credentials and database access on the server; AniList, Steam, and TVmaze work without keys, while TMDB needs a read access token or API key.
- Browse title details, screenshots, Steam community-review summaries, and recent reviews when Steam's review endpoint is available, with a direct store-page fallback.
- View Steam catalog prices in Indian rupees and AniList-listed streaming services for anime, with links where available.
- Track game ownership by storefront (Steam, Epic, consoles, physical, or other), including optional INR prices and purchase dates. Ownership is independent of play status and is included in JSON/CSV exports.
- Explore AniList recommendations based on up to three favorite or highest-rated anime, plus Steam releases matched to genres in your game library when available. AniList adult titles and Steam 18+, Adult Only, and sexually explicit games are excluded.

The Steam catalog is sourced from the Steam Store search endpoint; it primarily covers games available on Steam. Catalog availability depends on the upstream services.
Purchase records are entered manually; Afterglow does not connect to Steam or Epic accounts or import external libraries.

## Checks

```bash
npm run lint
npm run typecheck
npm run build
```

MongoDB is bound to `127.0.0.1` by default for local development. Do not expose the database directly to an untrusted network.
