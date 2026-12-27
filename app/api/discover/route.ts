import { z } from "zod";
import { getApiAuth } from "@/lib/auth";
import { formatCatalogPrice, type CatalogResult } from "@/lib/media";

const animeMediaSchema = z.object({
  id: z.number(),
  type: z.string(),
  isAdult: z.boolean(),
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
  tags: z.array(z.object({ isAdult: z.boolean() })).nullable(),
  seasonYear: z.number().nullable(),
  averageScore: z.number().nullable(),
});

const animePopularResponseSchema = z.object({
  data: z.object({
    Page: z.object({ media: z.array(animeMediaSchema) }),
  }),
});

const animeRecommendationsResponseSchema = z.object({
  data: z.object({
    Media: z.object({
      recommendations: z.object({
        nodes: z.array(
          z.object({
            mediaRecommendation: animeMediaSchema.nullable(),
          }),
        ),
      }).nullable(),
    }).nullable(),
  }),
});

const steamImageSchema = z
  .string()
  .url()
  .refine((value) => new URL(value).protocol === "https:");

const steamFeaturedResponseSchema = z.object({
  new_releases: z.object({
    items: z.array(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1),
        header_image: steamImageSchema.nullish(),
        large_capsule_image: steamImageSchema.nullish(),
        final_price: z.number().int().nonnegative().nullish(),
        currency: z.string().nullish(),
      }).passthrough(),
    ),
  }).optional(),
}).passthrough();

const steamGameMetadataSchema = z.object({
  genres: z.array(z.object({ description: z.string() })).nullish(),
  categories: z.array(z.object({ description: z.string() })).nullish(),
  required_age: z.union([z.number(), z.string()]).nullish(),
  short_description: z.string().nullish(),
  about_the_game: z.string().nullish(),
  content_descriptors: z.object({
    ids: z.array(z.number()).nullish(),
    notes: z.string().nullish(),
  }).nullish(),
}).passthrough();

const steamAppDetailsResponseSchema = z.record(
  z.string(),
  z.object({
    success: z.boolean(),
    data: steamGameMetadataSchema.nullish(),
  }),
);

const MAX_SEEDS = 3;
const MAX_GENRES = 12;
const MAX_EXCLUDED_IDS = 200;
const MAX_STEAM_RELEASE_CANDIDATES = 12;
const STEAM_CACHE_TTL_MS = 30 * 60 * 1000;
const NON_SPECIFIC_GAME_GENRES = new Set([
  "early access",
  "free to play",
  "indie",
]);
const EXPLICIT_GAME_CONTENT_PATTERN =
  /\b(?:adult[-\s]+only|adult\s+(?:content|themes?)|femboy|hentai|ecchi|porn(?:ography)?|nsfw|nudity|nude|erotic|sexual(?:ly)?|sex|fetish|lewd|uncensored|dating\s+sim(?:ulator)?|sex\s+sim(?:ulator)?)\b/i;
const steamResponseCache = new Map<
  string,
  { expiresAt: number; value: Promise<unknown> }
>();

export async function GET(request: Request) {
  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  const { searchParams } = new URL(request.url);
  let animeSeeds: string[];
  let gameSeeds: string[];
  let animeGenres: string[];
  let gameGenres: string[];
  let ownedAnimeIds: string[];
  let ownedGameIds: string[];

  try {
    animeSeeds = parseIds(
      searchParams.get("animeSeeds") ?? searchParams.get("animeSeed"),
      MAX_SEEDS,
    );
    gameSeeds = parseIds(searchParams.get("gameSeeds"), MAX_SEEDS);
    animeGenres = parseGenres(searchParams.get("animeGenres"));
    gameGenres = parseGenres(searchParams.get("gameGenres"));
    ownedAnimeIds = parseIds(searchParams.get("ownedAnimeIds"), MAX_EXCLUDED_IDS);
    ownedGameIds = parseIds(searchParams.get("ownedGameIds"), MAX_EXCLUDED_IDS);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Invalid discovery filters." },
      { status: 400 },
    );
  }

  const [animeResult, gameResult] = await Promise.allSettled([
    getAnimeDiscovery(animeSeeds, animeGenres, new Set(ownedAnimeIds)),
    getSteamDiscovery(gameSeeds, gameGenres, new Set(ownedGameIds)),
  ]);
  const errors = {
    anime:
      animeResult.status === "rejected"
        ? "Could not load AniList recommendations right now."
        : null,
    games:
      gameResult.status === "rejected"
        ? "Could not verify Steam recommendations right now."
        : null,
  };

  if (animeResult.status === "rejected") {
    console.error("Failed to load anime discovery picks:", animeResult.reason);
  }

  if (gameResult.status === "rejected") {
    console.error("Failed to load Steam discovery picks:", gameResult.reason);
  }

  if (errors.anime && errors.games) {
    return Response.json(
      { error: "Discovery services are temporarily unavailable." },
      { status: 502 },
    );
  }

  return Response.json({
    anime: animeResult.status === "fulfilled" ? animeResult.value.results : [],
    games: gameResult.status === "fulfilled" ? gameResult.value.results : [],
    animeSource:
      animeResult.status === "fulfilled"
        ? animeResult.value.source
        : "popular",
    gamesSource:
      gameResult.status === "fulfilled"
        ? gameResult.value.source
        : "new-releases",
    errors,
  });
}

async function getAnimeDiscovery(
  seeds: string[],
  genres: string[],
  ownedIds: Set<string>,
): Promise<{
  results: CatalogResult[];
  source: "recommendations" | "genre-matches" | "popular";
}> {
  if (seeds.length > 0) {
    const seedResults = await Promise.allSettled(
      seeds.map((seed) => fetchAnimeRecommendations(seed)),
    );
    const recommendations = new Map<
      number,
      { anime: z.infer<typeof animeMediaSchema>; matches: number }
    >();

    for (const result of seedResults) {
      if (result.status === "rejected") {
        console.error("AniList personalized recommendation lookup failed:", result.reason);
        continue;
      }

      for (const anime of result.value) {
        if (
          anime.type !== "ANIME" ||
          isAnimeExplicit(anime) ||
          ownedIds.has(String(anime.id))
        ) {
          continue;
        }

        const existing = recommendations.get(anime.id);
        recommendations.set(anime.id, {
          anime,
          matches: (existing?.matches ?? 0) + 1,
        });
      }
    }

    const rankedRecommendations = [...recommendations.values()]
      .sort(
        (a, b) =>
          b.matches - a.matches ||
          (b.anime.averageScore ?? 0) - (a.anime.averageScore ?? 0),
      )
      .slice(0, 24)
      .map(({ anime }) => mapAnime(anime));

    if (rankedRecommendations.length > 0) {
      return { results: rankedRecommendations, source: "recommendations" };
    }
  }

  if (genres.length > 0) {
    try {
      const genreMatches = await fetchAnimeByGenres(genres, ownedIds);
      if (genreMatches.length > 0) {
        return { results: genreMatches, source: "genre-matches" };
      }
    } catch (error) {
      console.error("AniList genre-matched discovery failed:", error);
    }
  }

  const popular = await fetchPopularAnime(ownedIds);
  return { results: popular, source: "popular" };
}

async function fetchAnimeRecommendations(
  seed: string,
): Promise<z.infer<typeof animeMediaSchema>[]> {
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: `query ($id: Int) {
        Media(id: $id, type: ANIME) {
          recommendations(perPage: 24, sort: RATING_DESC) {
            nodes {
              mediaRecommendation {
                id
                type
                isAdult
                title { english romaji }
                coverImage { extraLarge large }
                format
                episodes
                genres
                tags { isAdult }
                seasonYear
                averageScore
              }
            }
          }
        }
      }`,
      variables: { id: Number(seed) },
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    throw new Error(`AniList returned HTTP ${response.status}.`);
  }

  const payload = animeRecommendationsResponseSchema.parse(await response.json());

  return (
    payload.data.Media?.recommendations?.nodes.flatMap((node) =>
      node.mediaRecommendation ? [node.mediaRecommendation] : [],
    ) ?? []
  );
}

async function fetchAnimeByGenres(
  genres: string[],
  ownedIds: Set<string>,
): Promise<CatalogResult[]> {
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: `query ($genres: [String]) {
        Page(perPage: 24) {
          media(sort: POPULARITY_DESC, type: ANIME, isAdult: false, genre_in: $genres) {
            id
            type
            isAdult
            title { english romaji }
            coverImage { extraLarge large }
            format
            episodes
            genres
            tags { isAdult }
            seasonYear
            averageScore
          }
        }
      }`,
      variables: { genres },
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    throw new Error(`AniList returned HTTP ${response.status}.`);
  }

  const payload = animePopularResponseSchema.parse(await response.json());
  return payload.data.Page.media
    .filter(
      (anime) => !isAnimeExplicit(anime) && !ownedIds.has(String(anime.id)),
    )
    .map(mapAnime);
}

async function fetchPopularAnime(
  ownedIds: Set<string>,
): Promise<CatalogResult[]> {
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: `query {
        Page(perPage: 24) {
          media(sort: POPULARITY_DESC, type: ANIME, isAdult: false) {
            id
            type
            isAdult
            title { english romaji }
            coverImage { extraLarge large }
            format
            episodes
            genres
            tags { isAdult }
            seasonYear
            averageScore
          }
        }
      }`,
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    throw new Error(`AniList returned HTTP ${response.status}.`);
  }

  const payload = animePopularResponseSchema.parse(await response.json());
  return payload.data.Page.media
    .filter(
      (anime) => !isAnimeExplicit(anime) && !ownedIds.has(String(anime.id)),
    )
    .map(mapAnime);
}

async function getSteamDiscovery(
  seeds: string[],
  savedGenres: string[],
  ownedIds: Set<string>,
): Promise<{
  results: CatalogResult[];
  source: "library-match" | "new-releases";
}> {
  const url = new URL("https://store.steampowered.com/api/featuredcategories/");
  url.searchParams.set("cc", "IN");
  url.searchParams.set("l", "en");

  const payload = steamFeaturedResponseSchema.parse(
    await fetchSteamJson(url, "featured releases"),
  );
  const candidates = (payload.new_releases?.items ?? [])
    .filter(
      (game) =>
        !ownedIds.has(String(game.id)) &&
        !seeds.includes(String(game.id)) &&
        !containsExplicitGameContent(game.name),
    )
    .slice(0, MAX_STEAM_RELEASE_CANDIDATES);

  if (candidates.length === 0) {
    return { results: [], source: "new-releases" };
  }

  const metadataIds = [
    ...new Set([...seeds, ...candidates.map((game) => String(game.id))]),
  ];
  const metadataById = await fetchSteamMetadataBatch(metadataIds);

  const libraryGenres = new Set(
    savedGenres.map(normalizeGenre).filter(isUsefulGameGenre),
  );
  for (const id of seeds) {
    const metadata = metadataById.get(id);
    if (metadata) {
      for (const genre of metadata.genres ?? []) {
        const normalized = normalizeGenre(genre.description);
        if (isUsefulGameGenre(normalized)) libraryGenres.add(normalized);
      }
    }
  }

  const verifiedCandidates = candidates.flatMap((game) => {
    const metadata = metadataById.get(String(game.id));
    if (!metadata || isSteamMatureGame(String(game.id), game.name, metadata)) {
      return [];
    }

    const genres =
      metadata.genres?.map((genre) => genre.description.trim()).filter(Boolean) ??
      [];
    const matchingGenres = genres.filter((genre) => {
      const normalized = normalizeGenre(genre);
      return isUsefulGameGenre(normalized) && libraryGenres.has(normalized);
    });

    return [{ game, genres, matchingGenres }];
  });

  if (verifiedCandidates.length === 0) {
    throw new Error("Steam did not provide verifiable, age-appropriate game details.");
  }

  const matches = verifiedCandidates
    .filter((candidate) => candidate.matchingGenres.length > 0)
    .sort(
      (a, b) =>
        b.matchingGenres.length - a.matchingGenres.length ||
        candidates.indexOf(a.game) - candidates.indexOf(b.game),
    );
  const personalized = matches.length > 0;
  const selected = (personalized ? matches : verifiedCandidates).slice(0, 24);

  return {
    results: selected.map(({ game, genres, matchingGenres }) => ({
      title: game.name,
      type: "game",
      source: "steam",
      sourceId: String(game.id),
      coverImage: game.header_image ?? game.large_capsule_image ?? null,
      coverOrientation: game.header_image ? "landscape" : "portrait",
      totalUnits: null,
      genres,
      detail: [
        personalized
          ? `Matches your ${matchingGenres.slice(0, 2).join(" / ")} library`
          : "New Steam release",
        game.final_price === 0
          ? "Free"
          : game.final_price !== null &&
              game.final_price !== undefined &&
              game.currency
            ? formatCatalogPrice(game.currency, game.final_price)
            : null,
      ]
        .filter(Boolean)
        .join(" · "),
      discoveryReason: personalized ? "library-match" : "new-release",
    })),
    source: personalized ? "library-match" : "new-releases",
  };
}

async function fetchSteamGameMetadata(
  id: string,
): Promise<z.infer<typeof steamGameMetadataSchema> | null> {
  const url = new URL("https://store.steampowered.com/api/appdetails/");
  url.searchParams.set("appids", id);
  url.searchParams.set("cc", "IN");
  url.searchParams.set("l", "en");

  const payload = steamAppDetailsResponseSchema.parse(
    await fetchSteamJson(url, "game details"),
  );
  const game = payload[id];
  return game?.success ? game.data ?? null : null;
}

async function fetchSteamMetadataBatch(
  ids: string[],
): Promise<Map<string, z.infer<typeof steamGameMetadataSchema> | null>> {
  const results = new Map<
    string,
    z.infer<typeof steamGameMetadataSchema> | null
  >();
  const failures: unknown[] = [];
  let nextIndex = 0;

  await Promise.all(
    Array.from({ length: Math.min(4, ids.length) }, async () => {
      while (nextIndex < ids.length) {
        const index = nextIndex++;
        const id = ids[index];

        try {
          results.set(id, await fetchSteamGameMetadata(id));
        } catch (error) {
          results.set(id, null);
          failures.push(error);
        }
      }
    }),
  );

  if (failures.length > 0) {
    console.error(
      `Steam metadata could not be verified for ${failures.length} discovery titles.`,
      failures[0],
    );
  }

  return results;
}

async function fetchSteamJson(url: URL, resource: string): Promise<unknown> {
  const cacheKey = url.toString();
  const cached = steamResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const value = (async () => {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error(`Steam ${resource} returned HTTP ${response.status}.`);
    }

    return response.json();
  })();
  const cacheEntry = {
    expiresAt: Date.now() + STEAM_CACHE_TTL_MS,
    value,
  };
  steamResponseCache.set(cacheKey, cacheEntry);
  void value.catch(() => {
    if (steamResponseCache.get(cacheKey) === cacheEntry) {
      steamResponseCache.delete(cacheKey);
    }
  });

  return value;
}

function isSteamMatureGame(
  id: string,
  title: string,
  game: z.infer<typeof steamGameMetadataSchema>,
): boolean {
  const requiredAge = Number(game.required_age ?? 0);
  if (
    requiredAge >= 18 ||
    (game.content_descriptors?.ids ?? []).includes(2)
  ) {
    return true;
  }

  const searchableText = [
    title,
    game.short_description ?? "",
    game.about_the_game ?? "",
    game.content_descriptors?.notes ?? "",
    ...(game.genres ?? []).map((genre) => genre.description),
    ...(game.categories ?? []).map((category) => category.description),
  ]
    .join(" ")
    .replace(/<[^>]*>/g, " ");

  return containsExplicitGameContent(searchableText);
}

function containsExplicitGameContent(text: string): boolean {
  return EXPLICIT_GAME_CONTENT_PATTERN.test(text);
}

function parseIds(raw: string | null, maximum: number): string[] {
  if (!raw) return [];
  const values = raw.split(",").map((value) => value.trim()).filter(Boolean);

  if (
    values.length > maximum ||
    values.some((value) => !/^\d{1,12}$/.test(value))
  ) {
    throw new Error("Discovery IDs must be comma-separated numeric catalog IDs.");
  }

  return [...new Set(values)];
}

function parseGenres(raw: string | null): string[] {
  if (!raw) return [];
  const genres = raw.split(",").map((genre) => genre.trim()).filter(Boolean);

  if (
    genres.length > MAX_GENRES ||
    genres.some((genre) => genre.length > 40)
  ) {
    throw new Error("Discovery genre filters are invalid.");
  }

  return [...new Set(genres)];
}

function normalizeGenre(genre: string): string {
  return genre.trim().toLocaleLowerCase();
}

function isUsefulGameGenre(genre: string): boolean {
  return genre.length > 0 && !NON_SPECIFIC_GAME_GENRES.has(genre);
}

function isAnimeExplicit(anime: z.infer<typeof animeMediaSchema>): boolean {
  const explicitGenres = new Set(["ecchi", "hentai"]);
  return (
    anime.isAdult ||
    (anime.tags ?? []).some((tag) => tag.isAdult) ||
    (anime.genres ?? []).some((genre) =>
      explicitGenres.has(genre.toLocaleLowerCase()),
    )
  );
}

function mapAnime(anime: z.infer<typeof animeMediaSchema>): CatalogResult {
  return {
    title: anime.title.english ?? anime.title.romaji ?? "Untitled anime",
    type: "anime",
    source: "anilist",
    sourceId: String(anime.id),
    coverImage: anime.coverImage.extraLarge ?? anime.coverImage.large,
    coverOrientation: "portrait",
    totalUnits:
      anime.episodes !== null && anime.episodes > 0 ? anime.episodes : null,
    genres: anime.genres ?? [],
    detail: [
      anime.format,
      anime.seasonYear,
      anime.averageScore ? `${anime.averageScore}% AniList score` : null,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
