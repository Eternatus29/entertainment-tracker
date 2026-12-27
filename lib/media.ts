import { z } from "zod";

const httpsUrlSchema = z
  .string()
  .url()
  .refine((value) => new URL(value).protocol === "https:", {
    message: "Cover images must use HTTPS.",
  });

export const mediaTypeSchema = z.enum(["anime", "game", "movie", "series"]);
export const mediaStatusSchema = z.enum([
  "planned",
  "playing",
  "watching",
  "completed",
  "paused",
  "dropped",
]);

export const purchasePlatformSchema = z.enum([
  "steam",
  "epic",
  "playstation",
  "xbox",
  "nintendo",
  "physical",
  "other",
]);

export const mediaPurchaseSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    platform: purchasePlatformSchema,
    priceInr: z.number().min(0).max(100_000_000).nullable(),
    purchasedAt: z.string().datetime().nullable(),
  })
  .strict();

export const mediaInputSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    type: mediaTypeSchema,
    source: z.enum(["anilist", "steam", "tmdb", "tvmaze", "manual"]),
    sourceId: z.string().trim().max(80).nullable(),
    coverImage: httpsUrlSchema.nullable(),
    status: mediaStatusSchema,
    progress: z.number().int().min(0),
    totalUnits: z.number().int().positive().nullable(),
    score: z.number().min(1).max(10).nullable(),
    genres: z.array(z.string().trim().min(1).max(40)).max(12),
    favorite: z.boolean().default(false),
    platform: z.string().trim().max(80).default(""),
    playtimeHours: z.number().min(0).max(100_000).default(0),
    notes: z.string().trim().max(4000).default(""),
    completedAt: z.string().datetime().nullable().default(null),
    purchases: z.array(mediaPurchaseSchema).max(20).default([]),
  })
  .strict()
  .refine(
    (item) => item.totalUnits === null || item.progress <= item.totalUnits,
    { message: "Progress cannot exceed the total." },
  )
  .refine(
    (item) =>
      item.source === "manual"
        ? item.sourceId === null
        : item.sourceId !== null,
    { message: "Catalog entries must include a source ID." },
  )
  .refine(
    (item) =>
      item.source === "manual" ||
      (item.source === "anilist" && item.type === "anime") ||
      (item.source === "steam" && item.type === "game") ||
      (item.source === "tmdb" && item.type === "movie") ||
      (item.source === "tvmaze" && item.type === "series"),
    { message: "The catalog source does not match the entry type." },
  )
  .refine(
    (item) => item.type === "game" || item.purchases.length === 0,
    { message: "Purchase records can only be added to games." },
  );

export const mediaUpdateSchema = z
  .object({
    status: mediaStatusSchema.optional(),
    progress: z.number().int().min(0).optional(),
    totalUnits: z.number().int().positive().nullable().optional(),
    score: z.number().min(1).max(10).nullable().optional(),
    favorite: z.boolean().optional(),
    platform: z.string().trim().max(80).optional(),
    playtimeHours: z.number().min(0).max(100_000).optional(),
    notes: z.string().trim().max(4000).optional(),
    completedAt: z.string().datetime().nullable().optional(),
    purchases: z.array(mediaPurchaseSchema).max(20).optional(),
  })
  .strict()
  .refine((item) => Object.keys(item).length > 0, {
    message: "At least one field is required.",
  });

export const mediaItemSchema = mediaInputSchema.extend({
  id: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const mediaBackupSchema = z
  .object({
    version: z.literal(1),
    exportedAt: z.string().datetime(),
    items: z.array(mediaItemSchema).max(5000),
  })
  .strict();

export const mediaBackupImportResponseSchema = z.object({
  imported: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
});

export const mediaListResponseSchema = z.object({
  items: z.array(mediaItemSchema),
});

export const mediaItemResponseSchema = z.object({
  item: mediaItemSchema,
});

export const catalogResultSchema = z.object({
  title: z.string(),
  type: mediaTypeSchema,
  source: z.enum(["anilist", "steam", "tmdb", "tvmaze"]),
  sourceId: z.string(),
  coverImage: httpsUrlSchema.nullable(),
  coverOrientation: z.enum(["portrait", "landscape"]).optional(),
  totalUnits: z.number().int().positive().nullable(),
  genres: z.array(z.string()),
  detail: z.string(),
  discoveryReason: z.enum(["library-match", "new-release"]).optional(),
});

export const catalogResultsResponseSchema = z.object({
  results: z.array(catalogResultSchema),
});

export const discoveryResponseSchema = z.object({
  anime: z.array(catalogResultSchema),
  games: z.array(catalogResultSchema),
  animeSource: z.enum(["recommendations", "genre-matches", "popular"]),
  gamesSource: z.enum(["library-match", "new-releases"]),
  errors: z.object({
    anime: z.string().nullable(),
    games: z.string().nullable(),
  }),
});

export const gameReviewsResponseSchema = z.object({
  scoreDescription: z.string().nullable(),
  totalReviews: z.number().int().nonnegative(),
  positiveReviews: z.number().int().nonnegative(),
  negativeReviews: z.number().int().nonnegative(),
  reviews: z.array(
    z.object({
      reviewId: z.string(),
      language: z.string(),
      review: z.string().max(5000),
      recommended: z.boolean(),
      helpfulVotes: z.number().int().nonnegative(),
      playtimeHours: z.number().nonnegative(),
      createdAt: z.string().datetime(),
      earlyAccess: z.boolean(),
      receivedForFree: z.boolean(),
    }),
  ),
});

export const gameReviewsApiSchema = z.object({
  success: z.number(),
  query_summary: z.object({
    total_reviews: z.number().int().nonnegative(),
    total_positive: z.number().int().nonnegative(),
    total_negative: z.number().int().nonnegative(),
    review_score_desc: z.string(),
  }).optional(),
  reviews: z.array(
    z.object({
      recommendationid: z.string(),
      language: z.string(),
      review: z.string(),
      timestamp_created: z.number().int().nonnegative(),
      voted_up: z.boolean(),
      votes_up: z.number().int().nonnegative(),
      written_during_early_access: z.boolean().optional(),
      received_for_free: z.boolean().optional(),
      author: z.object({
        playtime_forever: z.number().nonnegative().optional(),
      }),
    }),
  ),
});

export const mediaDetailsSchema = z.object({
  type: mediaTypeSchema,
  title: z.string(),
  subtitle: z.string().nullable(),
  description: z.string().nullable(),
  coverImage: httpsUrlSchema.nullable(),
  bannerImage: httpsUrlSchema.nullable(),
  sourceUrl: httpsUrlSchema,
  status: z.string().nullable(),
  format: z.string().nullable(),
  genres: z.array(z.string()),
  tags: z.array(z.string()),
  episodes: z.number().int().positive().nullable(),
  duration: z.number().int().positive().nullable(),
  season: z.string().nullable(),
  year: z.number().int().positive().nullable(),
  averageScore: z.number().min(0).max(100).nullable(),
  popularity: z.number().int().nonnegative().nullable(),
  studios: z.array(z.string()),
  developers: z.array(z.string()),
  publishers: z.array(z.string()),
  platforms: z.array(z.string()),
  streamingPlatforms: z.array(
    z.object({
      name: z.string().min(1),
      url: httpsUrlSchema.nullable(),
    }),
  ),
  metacriticScore: z.number().int().min(0).max(100).nullable(),
  recommendations: z.number().int().nonnegative().nullable(),
  price: z.string().nullable(),
  screenshots: z.array(httpsUrlSchema).max(8),
  trailerUrl: httpsUrlSchema.nullable(),
});

export const mediaDetailsResponseSchema = z.object({
  details: mediaDetailsSchema,
});

export type MediaType = z.infer<typeof mediaTypeSchema>;
export type MediaStatus = z.infer<typeof mediaStatusSchema>;
export type PurchasePlatform = z.infer<typeof purchasePlatformSchema>;
export type MediaPurchase = z.infer<typeof mediaPurchaseSchema>;
export type MediaInput = z.infer<typeof mediaInputSchema>;
export type MediaCreateInput = z.input<typeof mediaInputSchema>;
export type MediaUpdate = z.infer<typeof mediaUpdateSchema>;
export type MediaDetails = z.infer<typeof mediaDetailsSchema>;
export type MediaBackup = z.infer<typeof mediaBackupSchema>;
export type CatalogDiscovery = z.infer<typeof discoveryResponseSchema>;
export type GameReviews = z.infer<typeof gameReviewsResponseSchema>;

export function formatCatalogPrice(currency: string, minorUnits: number): string {
  if (currency === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
    }).format(minorUnits / 100);
  }

  return `${currency} ${(minorUnits / 100).toFixed(2)}`;
}

export type MediaItem = MediaInput & {
  id: string;
  createdAt: string;
  updatedAt: string;
};

export type CatalogResult = {
  title: string;
  type: MediaType;
  source: "anilist" | "steam" | "tmdb" | "tvmaze";
  sourceId: string;
  coverImage: string | null;
  coverOrientation?: "portrait" | "landscape";
  totalUnits: number | null;
  genres: string[];
  detail: string;
  discoveryReason?: "library-match" | "new-release";
};
