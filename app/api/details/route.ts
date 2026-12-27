import { z } from "zod";
import { getApiAuth } from "@/lib/auth";
import { formatCatalogPrice, type MediaDetails } from "@/lib/media";
import { catalogDescriptionToText } from "@/lib/catalog-description";

const anilistDetailsSchema = z.object({
  data: z.object({
    Media: z.object({
      id: z.number(),
      title: z.object({
        english: z.string().nullable(),
        romaji: z.string().nullable(),
        native: z.string().nullable(),
      }),
      description: z.string().nullable(),
      coverImage: z.object({
        extraLarge: z.string().nullable(),
        large: z.string().nullable(),
      }),
      bannerImage: z.string().nullable(),
      format: z.string().nullable(),
      status: z.string().nullable(),
      episodes: z.number().nullable(),
      duration: z.number().nullable(),
      genres: z.array(z.string()).nullable(),
      season: z.string().nullable(),
      seasonYear: z.number().nullable(),
      averageScore: z.number().nullable(),
      popularity: z.number().nullable(),
      studios: z.object({
        nodes: z.array(z.object({ name: z.string() })),
      }),
      externalLinks: z.array(
        z.object({
          site: z.string(),
          url: z.string().url(),
          type: z.string(),
        }),
      ),
      tags: z.array(
        z.object({
          name: z.string(),
          isMediaSpoiler: z.boolean(),
        }),
      ),
      startDate: z.object({
        year: z.number().nullable(),
        month: z.number().nullable(),
        day: z.number().nullable(),
      }),
      siteUrl: z.string().url(),
      trailer: z
        .object({
          id: z.string(),
          site: z.string(),
        })
        .nullable(),
    }),
  }),
});

const steamGameSchema = z
  .object({
    type: z.string(),
    name: z.string(),
    steam_appid: z.number(),
    short_description: z.string().optional(),
    about_the_game: z.string().optional(),
    header_image: z.string().url().nullable().optional(),
    developers: z.array(z.string()).nullable().optional(),
    publishers: z.array(z.string()).nullable().optional(),
    platforms: z
      .object({
        windows: z.boolean().optional(),
        mac: z.boolean().optional(),
        linux: z.boolean().optional(),
      })
      .nullable()
      .optional(),
    genres: z.array(z.object({ description: z.string() })).nullable().optional(),
    categories: z.array(z.object({ description: z.string() })).nullable().optional(),
    release_date: z
      .object({
        coming_soon: z.boolean(),
        date: z.string(),
      })
      .nullable()
      .optional(),
    metacritic: z
      .object({
        score: z.number(),
      })
      .nullable()
      .optional(),
    recommendations: z
      .object({
        total: z.number(),
      })
      .nullable()
      .optional(),
    price_overview: z
      .object({
        currency: z.string(),
        initial: z.number(),
        final: z.number(),
        discount_percent: z.number(),
      })
      .nullable()
      .optional(),
    is_free: z.boolean().optional(),
    screenshots: z
      .array(
        z.object({
          path_full: z.string().url(),
        }),
      )
      .nullable()
      .optional(),
  })
  .passthrough();

const steamResponseSchema = z.record(
  z.string(),
  z.object({
    success: z.boolean(),
    data: steamGameSchema.optional(),
  }),
);

const tmdbMovieDetailsSchema = z.object({
  id: z.number(),
  title: z.string(),
  tagline: z.string().nullable(),
  overview: z.string().nullable(),
  poster_path: z.string().nullable(),
  backdrop_path: z.string().nullable(),
  release_date: z.string(),
  runtime: z.number().nullable(),
  genres: z.array(z.object({ name: z.string() })),
  vote_average: z.number(),
  popularity: z.number(),
  homepage: z.string().nullable(),
});

const tvmazeShowDetailsSchema = z.object({
  id: z.number(),
  name: z.string(),
  summary: z.string().nullable(),
  image: z.object({ original: z.string().nullable(), medium: z.string().nullable() }).nullable(),
  premiered: z.string().nullable(),
  ended: z.string().nullable(),
  status: z.string().nullable(),
  runtime: z.number().nullable(),
  averageRuntime: z.number().nullable(),
  genres: z.array(z.string()),
  network: z.object({ name: z.string(), country: z.object({ name: z.string() }).nullable() }).nullable(),
  webChannel: z.object({ name: z.string(), country: z.object({ name: z.string() }).nullable() }).nullable(),
  officialSite: z.string().nullable(),
  url: z.string(),
  rating: z.object({ average: z.number().nullable() }),
  externals: z.object({ imdb: z.string().nullable() }).nullable(),
});

export async function GET(request: Request) {
  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const id = searchParams.get("id")?.trim() ?? "";

  if (
    (type !== "anime" && type !== "game" && type !== "movie" && type !== "series") ||
    !/^\d{1,12}$/.test(id)
  ) {
    return Response.json(
      { error: "Choose a supported type with a valid catalog ID." },
      { status: 400 },
    );
  }

  try {
    const details =
      type === "anime"
        ? await getAnimeDetails(Number(id))
        : type === "game"
          ? await getGameDetails(id)
          : type === "movie"
            ? await getMovieDetails(id)
            : await getSeriesDetails(id);

    return Response.json({ details });
  } catch (error) {
    console.error(`Catalog details failed (${type}:${id}):`, error);
    return Response.json(
      {
        error:
          error instanceof CatalogNotFoundError
            ? error.message
            : `Could not load details from ${type === "anime" ? "AniList" : type === "game" ? "Steam" : type === "movie" ? "TMDB" : "TVmaze"}. Try again shortly.`,
      },
      { status: error instanceof CatalogNotFoundError ? 404 : 502 },
    );
  }
}

async function getAnimeDetails(id: number): Promise<MediaDetails> {
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: `query ($id: Int) {
        Media(id: $id, type: ANIME) {
          id
          title { english romaji native }
          description
          coverImage { extraLarge large }
          bannerImage
          format
          status
          episodes
          duration
          genres
          season
          seasonYear
          averageScore
          popularity
          studios(isMain: true) { nodes { name } }
          externalLinks { site url type }
          tags { name isMediaSpoiler }
          startDate { year month day }
          siteUrl
          trailer { id site }
        }
      }`,
      variables: { id },
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    throw new Error(`AniList returned HTTP ${response.status}.`);
  }

  const media = anilistDetailsSchema.parse(await response.json()).data.Media;
  const title =
    media.title.english ?? media.title.romaji ?? media.title.native ?? "Untitled anime";

  return {
    type: "anime",
    title,
    subtitle:
      media.title.native && media.title.native !== title
        ? media.title.native
        : null,
    description: catalogDescriptionToText(media.description),
    coverImage: media.coverImage.extraLarge ?? media.coverImage.large,
    bannerImage: media.bannerImage,
    sourceUrl: media.siteUrl,
    status: media.status,
    format: media.format,
    genres: media.genres ?? [],
    tags: media.tags
      .filter((tag) => !tag.isMediaSpoiler)
      .slice(0, 8)
      .map((tag) => tag.name),
    episodes:
      media.episodes !== null && media.episodes > 0 ? media.episodes : null,
    duration:
      media.duration !== null && media.duration > 0 ? media.duration : null,
    season: media.season,
    year: media.seasonYear ?? media.startDate.year,
    averageScore: media.averageScore,
    popularity: media.popularity,
    studios: media.studios.nodes.map((studio) => studio.name),
    developers: [],
    publishers: [],
    platforms: [],
    streamingPlatforms: mapStreamingPlatforms(media.externalLinks),
    metacriticScore: null,
    recommendations: null,
    price: null,
    screenshots: [],
    trailerUrl: getTrailerUrl(media.trailer),
  };
}

async function getMovieDetails(id: string): Promise<MediaDetails> {
  const token = process.env.TMDB_BEARER_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!token && !apiKey) {
    throw new Error("TMDB credentials are not configured.");
  }

  const url = new URL(`https://api.themoviedb.org/3/movie/${id}`);
  url.searchParams.set("language", "en-US");
  if (apiKey) url.searchParams.set("api_key", apiKey);

  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    throw response.status === 404
      ? new CatalogNotFoundError("TMDB does not have details for this movie.")
      : new Error(`TMDB returned HTTP ${response.status}.`);
  }

  const movie = tmdbMovieDetailsSchema.parse(await response.json());
  const coverImage = movie.poster_path
    ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
    : null;

  return {
    type: "movie",
    title: movie.title,
    subtitle: movie.tagline || null,
    description: catalogDescriptionToText(movie.overview),
    coverImage,
    bannerImage: movie.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`
      : null,
    sourceUrl: `https://www.themoviedb.org/movie/${movie.id}`,
    status: null,
    format: "Feature film",
    genres: movie.genres.map((genre) => genre.name),
    tags: [],
    episodes: null,
    duration: movie.runtime && movie.runtime > 0 ? movie.runtime : null,
    season: null,
    year: movie.release_date ? Number(movie.release_date.slice(0, 4)) || null : null,
    averageScore: Math.round(movie.vote_average * 10),
    popularity: Math.round(movie.popularity),
    studios: [],
    developers: [],
    publishers: [],
    platforms: [],
    streamingPlatforms: [],
    metacriticScore: null,
    recommendations: null,
    price: null,
    screenshots: [],
    trailerUrl: null,
  };
}

async function getSeriesDetails(id: string): Promise<MediaDetails> {
  const response = await fetch(`https://api.tvmaze.com/shows/${id}`, {
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    throw response.status === 404
      ? new CatalogNotFoundError("TVmaze does not have details for this series.")
      : new Error(`TVmaze returned HTTP ${response.status}.`);
  }

  const show = tvmazeShowDetailsSchema.parse(await response.json());
  const channel = show.network?.name ?? show.webChannel?.name ?? null;
  const sourceUrl = `https://www.tvmaze.com/shows/${show.id}`;

  return {
    type: "series",
    title: show.name,
    subtitle: channel,
    description: catalogDescriptionToText(show.summary),
    coverImage: show.image?.original ?? show.image?.medium ?? null,
    bannerImage: null,
    sourceUrl,
    status: show.status,
    format: "Web/TV series",
    genres: show.genres,
    tags: [],
    episodes: null,
    duration: show.averageRuntime ?? show.runtime,
    season: null,
    year: show.premiered ? Number(show.premiered.slice(0, 4)) || null : null,
    averageScore:
      show.rating.average !== null ? Math.round(show.rating.average * 10) : null,
    popularity: null,
    studios: [],
    developers: [],
    publishers: [],
    platforms: channel ? [channel] : [],
    streamingPlatforms: [],
    metacriticScore: null,
    recommendations: null,
    price: null,
    screenshots: [],
    trailerUrl: null,
  };
}

async function getGameDetails(id: string): Promise<MediaDetails> {
  const url = new URL("https://store.steampowered.com/api/appdetails/");
  url.searchParams.set("appids", id);
  url.searchParams.set("cc", "IN");
  url.searchParams.set("l", "en");

  const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });

  if (!response.ok) {
    throw new Error(`Steam returned HTTP ${response.status}.`);
  }

  const payload = steamResponseSchema.parse(await response.json())[id];

  if (!payload?.success || !payload.data || payload.data.type !== "game") {
    throw new CatalogNotFoundError("Steam does not have details for this game.");
  }

  const game = payload.data;
  const genres = (game.genres ?? []).map((genre) => genre.description);
  const platforms = [
    game.platforms?.windows ? "Windows" : null,
    game.platforms?.mac ? "macOS" : null,
    game.platforms?.linux ? "Linux" : null,
  ].filter((platform): platform is string => platform !== null);
  const price = game.is_free
    ? "Free to play"
    : game.price_overview
      ? formatCatalogPrice(
          game.price_overview.currency,
          game.price_overview.final,
        )
      : null;

  return {
    type: "game",
    title: game.name,
    subtitle: null,
    description: catalogDescriptionToText(
      game.about_the_game ?? game.short_description ?? "",
    ),
    coverImage: game.header_image ?? null,
    bannerImage: game.header_image ?? null,
    sourceUrl: `https://store.steampowered.com/app/${game.steam_appid}/`,
    status: null,
    format: null,
    genres,
    tags: (game.categories ?? []).map((category) => category.description).slice(0, 8),
    episodes: null,
    duration: null,
    season: null,
    year: getReleaseYear(game.release_date?.date),
    averageScore: null,
    popularity: null,
    studios: [],
    developers: game.developers ?? [],
    publishers: game.publishers ?? [],
    platforms,
    streamingPlatforms: [],
    metacriticScore: game.metacritic?.score ?? null,
    recommendations: game.recommendations?.total ?? null,
    price,
    screenshots: (game.screenshots ?? [])
      .slice(0, 8)
      .map((screenshot) => screenshot.path_full),
    trailerUrl: null,
  };
}

function getTrailerUrl(
  trailer: { id: string; site: string } | null,
): string | null {
  if (!trailer) return null;

  if (trailer.site.toLowerCase() === "youtube") {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(trailer.id)}`;
  }

  if (trailer.site.toLowerCase() === "dailymotion") {
    return `https://www.dailymotion.com/video/${encodeURIComponent(trailer.id)}`;
  }

  return null;
}

function getReleaseYear(releaseDate: string | undefined): number | null {
  const year = releaseDate?.match(/\b(?:19|20)\d{2}\b/)?.[0];
  return year ? Number(year) : null;
}

function mapStreamingPlatforms(
  externalLinks: { site: string; url: string; type: string }[],
): MediaDetails["streamingPlatforms"] {
  const platforms = new Map<string, MediaDetails["streamingPlatforms"][number]>();

  externalLinks
    .filter((link) => link.type === "STREAMING" && link.site.trim())
    .forEach((link) => {
      const key = link.site.trim().toLocaleLowerCase();
      if (platforms.has(key)) return;

      const url = new URL(link.url);
      if (url.protocol === "http:") {
        url.protocol = "https:";
      }

      platforms.set(key, {
        name: link.site.trim(),
        url: url.protocol === "https:" ? url.toString() : null,
      });
    });

  return [...platforms.values()].slice(0, 12);
}

class CatalogNotFoundError extends Error {}
