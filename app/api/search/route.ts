import { z } from "zod";
import { getApiAuth } from "@/lib/auth";
import { formatCatalogPrice, type CatalogResult } from "@/lib/media";

const anilistResponseSchema = z.object({
  data: z.object({
    Page: z.object({
      media: z.array(
        z.object({
          id: z.number(),
          title: z.object({
            english: z.string().nullable(),
            romaji: z.string().nullable(),
          }),
          coverImage: z.object({
            extraLarge: z.string().nullable(),
            large: z.string().nullable(),
          }),
          format: z.string().nullable(),
          episodes: z.number().nullable(),
          genres: z.array(z.string()).nullable(),
          seasonYear: z.number().nullable(),
        }),
      ),
    }),
  }),
});

const steamResponseSchema = z.object({
  items: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      type: z.string(),
      tiny_image: z.string(),
      price: z.object({
        currency: z.string(),
        initial: z.number(),
        final: z.number(),
      }).nullish(),
    }),
  ),
});

const tmdbMovieSearchSchema = z.object({
  results: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      poster_path: z.string().nullable(),
      genre_ids: z.array(z.number()).optional(),
      release_date: z.string().optional(),
      adult: z.boolean().optional(),
    }),
  ),
});

const tvmazeSearchSchema = z.array(
  z.object({
    show: z.object({
      id: z.number(),
      name: z.string(),
      premiered: z.string().nullable(),
      genres: z.array(z.string()),
      image: z
        .object({
          medium: z.string().nullable(),
          original: z.string().nullable(),
        })
        .nullable(),
    }),
  }),
);

export async function GET(request: Request) {
  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const query = searchParams.get("q")?.trim() ?? "";

  if (
    (type !== "anime" && type !== "game" && type !== "movie" && type !== "series") ||
    query.length < 2 ||
    query.length > 80
  ) {
    return Response.json(
      { error: "Choose a collection and enter 2–80 search characters." },
      { status: 400 },
    );
  }

  try {
    const results =
      type === "anime"
        ? await searchAnime(query)
        : type === "game"
          ? await searchGames(query)
          : type === "movie"
            ? await searchMovies(query)
            : await searchSeries(query);

    return Response.json({ results });
  } catch (error) {
    console.error(`Catalog search failed (${type}):`, error);
    if (error instanceof Error && error.message === "TMDB_MOVIE_SEARCH_NOT_CONFIGURED") {
      return Response.json(
        { error: "Add TMDB_BEARER_TOKEN or TMDB_API_KEY to .env.local to search movies." },
        { status: 503 },
      );
    }
    return Response.json(
      { error: `The ${type === "anime" ? "AniList" : type === "game" ? "Steam" : "catalog"} is unavailable. Try again shortly.` },
      { status: 502 },
    );
  }
}

async function searchAnime(query: string): Promise<CatalogResult[]> {
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: `query ($search: String) {
        Page(perPage: 12) {
          media(search: $search, type: ANIME, isAdult: false) {
            id
            title { english romaji }
            coverImage { extraLarge large }
            format
            episodes
            genres
            seasonYear
          }
        }
      }`,
      variables: { search: query },
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    throw new Error(`AniList returned HTTP ${response.status}.`);
  }

  const payload = anilistResponseSchema.parse(await response.json());

  return payload.data.Page.media.map((anime) => ({
    title: anime.title.english ?? anime.title.romaji ?? "Untitled anime",
    type: "anime",
    source: "anilist",
    sourceId: String(anime.id),
    coverImage: anime.coverImage.extraLarge ?? anime.coverImage.large,
    totalUnits:
      anime.episodes !== null && anime.episodes > 0 ? anime.episodes : null,
    genres: anime.genres ?? [],
    detail: [anime.format, anime.seasonYear].filter(Boolean).join(" · "),
  }));
}

async function searchGames(query: string): Promise<CatalogResult[]> {
  const url = new URL("https://store.steampowered.com/api/storesearch/");
  url.searchParams.set("term", query);
  url.searchParams.set("l", "en");
  url.searchParams.set("cc", "IN");

  const response = await fetch(url, {
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    throw new Error(`Steam returned HTTP ${response.status}.`);
  }

  const payload = steamResponseSchema.parse(await response.json());

  return payload.items
    .filter((game) => game.type === "app")
    .slice(0, 12)
    .map((game) => ({
      title: game.name,
      type: "game",
      source: "steam",
      sourceId: String(game.id),
      coverImage: game.tiny_image,
      totalUnits: null,
      genres: [],
      detail:
        game.price?.final === 0
          ? "Steam · Free"
          : game.price
            ? `Steam · ${formatCatalogPrice(
                game.price.currency,
                game.price.final,
              )}`
            : "Steam Store",
    }));
}

async function searchMovies(query: string): Promise<CatalogResult[]> {
  const token = process.env.TMDB_BEARER_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();

  if (!token && !apiKey) {
    throw new Error("TMDB_MOVIE_SEARCH_NOT_CONFIGURED");
  }

  const url = new URL("https://api.themoviedb.org/3/search/movie");
  url.searchParams.set("query", query);
  url.searchParams.set("include_adult", "false");
  url.searchParams.set("language", "en-US");
  if (apiKey) url.searchParams.set("api_key", apiKey);

  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    throw new Error(`TMDB returned HTTP ${response.status}.`);
  }

  const payload = tmdbMovieSearchSchema.parse(await response.json());

  return payload.results
    .filter((movie) => !movie.adult)
    .slice(0, 12)
    .map((movie) => ({
      title: movie.title,
      type: "movie",
      source: "tmdb",
      sourceId: String(movie.id),
      coverImage: movie.poster_path
        ? `https://image.tmdb.org/t/p/w342${movie.poster_path}`
        : null,
      coverOrientation: "portrait",
      totalUnits: 1,
      genres:
        movie.genre_ids
          ?.map(mapTmdbGenre)
          .filter((genre): genre is string => genre !== null) ?? [],
      detail: movie.release_date
        ? `TMDB · ${movie.release_date.slice(0, 4)}`
        : "TMDB",
    }));
}

async function searchSeries(query: string): Promise<CatalogResult[]> {
  const url = new URL("https://api.tvmaze.com/search/shows");
  url.searchParams.set("q", query);

  const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) {
    throw new Error(`TVmaze returned HTTP ${response.status}.`);
  }

  const payload = tvmazeSearchSchema.parse(await response.json());

  return payload.slice(0, 12).map(({ show }) => ({
    title: show.name,
    type: "series",
    source: "tvmaze",
    sourceId: String(show.id),
    coverImage:
      show.image?.medium ?? show.image?.original
        ? show.image?.medium ?? show.image?.original ?? null
        : null,
    coverOrientation: "portrait",
    totalUnits: null,
    genres: show.genres,
    detail: show.premiered
      ? `TVmaze · ${show.premiered.slice(0, 4)}`
      : "TVmaze",
  }));
}

function mapTmdbGenre(id: number): string | null {
  const genres: Record<number, string> = {
    28: "Action",
    12: "Adventure",
    16: "Animation",
    35: "Comedy",
    80: "Crime",
    99: "Documentary",
    18: "Drama",
    10751: "Family",
    14: "Fantasy",
    36: "History",
    27: "Horror",
    10402: "Music",
    9648: "Mystery",
    10749: "Romance",
    878: "Science Fiction",
    10770: "TV Movie",
    53: "Thriller",
    10752: "War",
    37: "Western",
  };
  return genres[id] ?? null;
}
