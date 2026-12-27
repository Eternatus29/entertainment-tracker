# Afterglow

A personal library for the games you have played and anime you have watched. Search AniList and the Steam Store, track your status and episode progress, and add ratings. Your collection lives in MongoDB on your own machine.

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

3. Copy `.env.example` to `.env.local` if you want to customize the local MongoDB connection or add a TMDB read access token/API key for movie search.

4. Start the app:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

MongoDB stores its data in the persistent `mongo-data` Docker volume. `docker compose down` stops MongoDB without deleting your library; avoid `docker compose down -v` unless you intend to remove the data.

This app is designed for personal, local use and does not include user accounts or authentication. Put it behind an authentication layer and restrict network access before hosting it for anyone else.

## Features

- Search anime from AniList, games from the Steam Store, movies from TMDB, and web series from TVmaze.
- Add titles from a catalog or create a manual entry.
- Track planned, active, completed, paused, and dropped titles.
- Track episode or game progress, ratings, favorites, platforms, playtime, completion dates, and personal notes.
- Search across titles, genres, platforms, and notes; filter by type, status, or favorites; sort and switch between grid and list views.
- Navigate a dedicated overview, all-library, games, anime, and discovery page from the persistent sidebar.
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

MongoDB is bound to `127.0.0.1` by default for local development. Do not expose this unauthenticated database to an untrusted network.
