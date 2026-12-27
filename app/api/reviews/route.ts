import { z } from "zod";
import { getApiAuth } from "@/lib/auth";
import {
  gameReviewsApiSchema,
  gameReviewsResponseSchema,
} from "@/lib/media";

export async function GET(request: Request) {
  const authResult = await getApiAuth(request);
  if (!authResult.ok) return authResult.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";

  if (!/^\d{1,12}$/.test(id)) {
    return Response.json(
      { error: "Choose a game with a valid Steam catalog ID." },
      { status: 400 },
    );
  }

  try {
    const url = new URL(`https://store.steampowered.com/appreviews/${id}`);
    url.searchParams.set("json", "1");
    url.searchParams.set("filter", "recent");
    url.searchParams.set("language", "english");
    url.searchParams.set("num_per_page", "8");
    url.searchParams.set("review_type", "all");
    url.searchParams.set("purchase_type", "all");

    const response = await fetch(url, {
      redirect: "manual",
      headers: {
        Accept: "application/json",
        "User-Agent": "Afterglow/1.0",
      },
      signal: AbortSignal.timeout(12_000),
    });

    if (!response.ok) {
      throw new Error(`Steam returned HTTP ${response.status}.`);
    }

    if (!response.headers.get("content-type")?.includes("application/json")) {
      throw new Error("Steam did not return a JSON review response.");
    }

    const payload = gameReviewsApiSchema.parse(await response.json());

    if (payload.success !== 1) {
      throw new Error("Steam did not return review data for this game.");
    }

    const reviews = payload.reviews.map((review) => ({
      reviewId: review.recommendationid,
      language: review.language,
      review: review.review.slice(0, 5000),
      recommended: review.voted_up,
      helpfulVotes: review.votes_up,
      playtimeHours: (review.author.playtime_forever ?? 0) / 60,
      createdAt: new Date(review.timestamp_created * 1000).toISOString(),
      earlyAccess: review.written_during_early_access ?? false,
      receivedForFree: review.received_for_free ?? false,
    }));
    const result = gameReviewsResponseSchema.parse({
      scoreDescription: payload.query_summary?.review_score_desc ?? null,
      totalReviews: payload.query_summary?.total_reviews ?? reviews.length,
      positiveReviews: payload.query_summary?.total_positive ?? 0,
      negativeReviews: payload.query_summary?.total_negative ?? 0,
      reviews,
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error("Steam returned an unexpected reviews response:", error);
    } else {
      console.error("Failed to load Steam reviews:", error);
    }

    return Response.json(
      { error: "Could not load Steam community reviews. Try opening the Steam page instead." },
      { status: 502 },
    );
  }
}
