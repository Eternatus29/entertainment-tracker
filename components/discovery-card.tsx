"use client";

import Image from "next/image";
import { ExternalLink, Gamepad2, Clapperboard, LoaderCircle, Plus } from "lucide-react";
import type { CatalogResult } from "@/lib/media";
import { resetPointerTilt, updatePointerTilt } from "@/lib/pointer-tilt";
import { Button } from "@/components/ui/button";

export function DiscoveryCard({
  recommendation,
  saving,
  onAdd,
  index,
}: {
  recommendation: CatalogResult;
  saving: boolean;
  onAdd: () => void;
  index: number;
}) {
  const catalogUrl = recommendation.type === "anime"
    ? `https://anilist.co/anime/${encodeURIComponent(recommendation.sourceId)}`
    : `https://store.steampowered.com/app/${encodeURIComponent(recommendation.sourceId)}/`;
  const orientation =
    recommendation.coverOrientation ??
    (recommendation.type === "game" ? "landscape" : "portrait");

  return (
    <article
      className="discovery-card"
      data-media-type={recommendation.type}
      style={{ animationDelay: `${Math.min(index * 55, 330)}ms` }}
      onPointerMove={updatePointerTilt}
      onPointerLeave={resetPointerTilt}
    >
      <a
        className="discovery-cover"
        data-cover-orientation={orientation}
        href={catalogUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={`Browse ${recommendation.title} on ${recommendation.type === "anime" ? "AniList" : "Steam"}`}
      >
        {recommendation.coverImage ? (
          <Image
            src={recommendation.coverImage}
            alt=""
            fill
            sizes="(max-width: 640px) 42vw, (max-width: 1100px) 28vw, 22vw"
            loading={index === 0 ? "eager" : "lazy"}
            unoptimized
          />
        ) : (
          <div className="cover-placeholder">
            {recommendation.type === "anime" ? <Clapperboard size={28} /> : <Gamepad2 size={28} />}
          </div>
        )}
        <span className="discovery-cover-label">
          {recommendation.type === "anime"
            ? "ANIME PICK"
            : recommendation.discoveryReason === "library-match"
              ? "LIBRARY MATCH"
              : "NEW RELEASE"}
        </span>
      </a>
      <div className="discovery-card-copy">
        <a
          className="discovery-title"
          href={catalogUrl}
          target="_blank"
          rel="noreferrer"
          title={`Browse ${recommendation.title}`}
        >
          {recommendation.title}
          <ExternalLink size={12} />
        </a>
        <p>
          {recommendation.detail ||
            (recommendation.genres.slice(0, 2).join(" · ") || "Explore the catalog")}
        </p>
        <div className="discovery-card-footer">
          <span>
            {recommendation.genres.slice(0, 1).join("") ||
              (recommendation.type === "anime" ? "AniList pick" : "Steam pick")}
          </span>
          <Button
            type="button"
            size="sm"
            className="discovery-add"
            onClick={onAdd}
            disabled={saving}
            aria-label={`Add ${recommendation.title} to library`}
          >
            {saving ? <LoaderCircle size={13} className="spin" /> : <Plus size={13} />}
            Add
          </Button>
        </div>
      </div>
    </article>
  );
}
