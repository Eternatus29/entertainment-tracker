"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  BookmarkPlus,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  CircleCheck,
  Clapperboard,
  Clock3,
  Download,
  ExternalLink,
  FileUp,
  Gamepad2,
  Gauge,
  Heart,
  LayoutGrid,
  LayoutDashboard,
  Library,
  LoaderCircle,
  List,
  MessageSquare,
  Monitor,
  Play,
  Plus,
  ShoppingBag,
  Search,
  SearchX,
  Sparkles,
  Star,
  Shuffle,
  Tag,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TvMinimalPlay,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  catalogResultsResponseSchema,
  discoveryResponseSchema,
  formatCatalogPrice,
  gameReviewsResponseSchema,
  type GameReviews,
  mediaBackupImportResponseSchema,
  mediaBackupSchema,
  mediaDetailsResponseSchema,
  mediaItemResponseSchema,
  mediaListResponseSchema,
  mediaStatusSchema,
  type CatalogResult,
  type CatalogDiscovery,
  type MediaCreateInput,
  type MediaDetails,
  type MediaItem,
  type MediaStatus,
  type MediaType,
  type MediaUpdate,
} from "@/lib/media";
import { DiscoveryCard } from "@/components/discovery-card";
import { AccountControls } from "@/components/account-controls";
import { ProfileSettings } from "@/components/profile-settings";
import { HeroPortal } from "@/components/hero-portal";
import { PurchaseManager } from "@/components/purchase-manager";
import { resetPointerTilt, updatePointerTilt } from "@/lib/pointer-tilt";
import { getPurchasePlatformLabel } from "@/lib/purchases";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";

const STATUSES: { value: MediaStatus; label: string }[] = [
  { value: "playing", label: "Playing" },
  { value: "watching", label: "Watching" },
  { value: "completed", label: "Completed" },
  { value: "planned", label: "Plan to start" },
  { value: "paused", label: "On hold" },
  { value: "dropped", label: "Dropped" },
];

const errorSchema = z.object({ error: z.string() });

export type TrackerPage = "overview" | "library" | "games" | "anime" | "movies" | "series" | "discover" | "profile";
type SortMode = "recent" | "title" | "rating" | "playtime" | "progress";
type ViewMode = "grid" | "list";
type PersonalDraft = {
  id: string;
  favorite: boolean;
  platform: string;
  playtimeHours: string;
  completedDate: string;
  notes: string;
};

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "recent", label: "Recently updated" },
  { value: "title", label: "Title A–Z" },
  { value: "rating", label: "Highest rated" },
  { value: "playtime", label: "Most playtime" },
  { value: "progress", label: "Most progress" },
];

async function getApiError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = errorSchema.safeParse(body);
  return parsed.success ? parsed.data.error : "Something went wrong. Please try again.";
}

function isSortMode(value: string | null): value is SortMode {
  return value !== null && SORT_OPTIONS.some((option) => option.value === value);
}

function formatHours(hours: number): string {
  return `${hours.toLocaleString(undefined, { maximumFractionDigits: 1 })}h`;
}

function makePersonalDraft(item: MediaItem): PersonalDraft {
  return {
    id: item.id,
    favorite: item.favorite,
    platform: item.platform,
    playtimeHours: String(item.playtimeHours),
    completedDate: item.completedAt
      ? new Date(item.completedAt).toISOString().slice(0, 10)
      : "",
    notes: item.notes,
  };
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function csvCell(value: string | number | boolean | null): string {
  const text = value === null ? "" : String(value);
  const safeText = /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function getCsv(items: MediaItem[]): string {
  const headers = [
    "Title",
    "Type",
    "Status",
    "Rating",
    "Progress",
    "Total units",
    "Platform",
    "Playtime hours",
    "Completed at",
    "Favorite",
    "Genres",
    "Notes",
    "Source",
    "Purchases",
    "Added at",
    "Updated at",
  ];
  const rows = items.map((item) =>
    [
      item.title,
      item.type,
      item.status,
      item.score,
      item.progress,
      item.totalUnits,
      item.platform,
      item.playtimeHours,
      item.completedAt,
      item.favorite,
      item.genres.join(", "),
      item.notes,
      item.source,
      item.purchases
        .map((purchase) => {
          const label = getPurchasePlatformLabel(purchase.platform);
          const price =
            purchase.priceInr === null
              ? ""
              : ` · ${formatCatalogPrice("INR", Math.round(purchase.priceInr * 100))}`;
          const date = purchase.purchasedAt
            ? ` · ${purchase.purchasedAt.slice(0, 10)}`
            : "";
          return `${label}${price}${date}`;
        })
        .join(" | "),
      item.createdAt,
      item.updatedAt,
    ]
      .map(csvCell)
      .join(","),
  );

  return [headers.map(csvCell).join(","), ...rows].join("\r\n");
}

function DataToolsDialog({
  open,
  items,
  onClose,
  onImport,
}: {
  open: boolean;
  items: MediaItem[];
  onClose: () => void;
  onImport: (backup: unknown) => Promise<{ imported: number; skipped: number }>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function exportJson() {
    const backup = mediaBackupSchema.parse({
      version: 1,
      exportedAt: new Date().toISOString(),
      items,
    });
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(
      `afterglow-backup-${date}.json`,
      JSON.stringify(backup, null, 2),
      "application/json",
    );
    setSuccess("A complete JSON backup has been downloaded.");
    setError(null);
  }

  function exportCsv() {
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(
      `afterglow-library-${date}.csv`,
      `\uFEFF${getCsv(items)}`,
      "text/csv;charset=utf-8",
    );
    setSuccess("A spreadsheet-ready CSV has been downloaded.");
    setError(null);
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setBusy(true);
    setError(null);
    setSuccess(null);

    try {
      if (file.size > 5 * 1024 * 1024) {
        throw new Error("Backup files must be 5 MB or smaller.");
      }

      const backupData: unknown = JSON.parse(await file.text());
      const parsed = mediaBackupSchema.safeParse(backupData);

      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "This backup file is invalid.");
      }

      const result = await onImport(parsed.data);
      setSuccess(`Restored ${result.imported} titles. ${result.skipped} duplicates were skipped.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read this backup file.");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="dialog-content data-tools-dialog">
        <DialogHeader className="dialog-heading">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR DATA, YOURS</div>
          <DialogTitle className="dialog-title">Library data tools<span className="heading-period">.</span></DialogTitle>
          <DialogDescription className="dialog-description">
            Export a portable backup or restore entries without replacing your existing collection.
          </DialogDescription>
        </DialogHeader>

        <div className="data-tool-options">
          <article className="data-tool-option">
            <div className="data-tool-icon"><Download size={18} /></div>
            <div>
              <h3>Full JSON backup</h3>
              <p>Preserves ratings, notes, favorites, progress, and dates for a future restore.</p>
            </div>
            <Button className="button-primary" onClick={exportJson}>
              <Download size={15} /> Export JSON
            </Button>
          </article>
          <article className="data-tool-option">
            <div className="data-tool-icon"><FileUp size={18} /></div>
            <div>
              <h3>Restore a backup</h3>
              <p>Validates the file and adds only titles that are not already in your library.</p>
            </div>
            <input
              ref={inputRef}
              className="sr-only"
              type="file"
              accept=".json,application/json"
              aria-label="Choose a JSON backup file"
              onChange={(event) => void importFile(event)}
              disabled={busy}
            />
            <Button
              variant="outline"
              className="button-outline"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
            >
              {busy ? <LoaderCircle size={15} className="spin" /> : <FileUp size={15} />}
              Import JSON
            </Button>
          </article>
          <article className="data-tool-option">
            <div className="data-tool-icon"><FileUp size={18} /></div>
            <div>
              <h3>Spreadsheet export</h3>
              <p>Download your complete library as a CSV for spreadsheets and personal analysis.</p>
            </div>
            <Button variant="outline" className="button-outline" onClick={exportCsv}>
              <Download size={15} /> Export CSV
            </Button>
          </article>
        </div>

        {error && <div className="dialog-error" role="alert"><AlertCircle size={16} />{error}</div>}
        {success && <div className="data-tool-success" role="status"><Check size={15} />{success}</div>}
        <div className="dialog-footer"><span><Sparkles size={13} /></span> Import adds missing titles; it never replaces or deletes existing data.</div>
      </DialogContent>
    </Dialog>
  );
}

function getLibrarySeeds(
  items: MediaItem[],
  type: MediaType,
  source: "anilist" | "steam",
): string[] {
  const seen = new Set<string>();

  return items
    .filter(
      (item) =>
        item.type === type && item.source === source && item.sourceId !== null,
    )
    .sort(
      (a, b) =>
        Number(b.favorite) - Number(a.favorite) ||
        (b.score ?? 0) - (a.score ?? 0) ||
        b.playtimeHours - a.playtimeHours ||
        b.updatedAt.localeCompare(a.updatedAt),
    )
    .flatMap((item) => {
      if (item.sourceId === null || seen.has(item.sourceId)) return [];
      seen.add(item.sourceId);
      return [item.sourceId];
    })
    .slice(0, 3);
}

function getLibraryGenres(items: MediaItem[], type: MediaType): string[] {
  const genreCounts = new Map<string, { name: string; count: number }>();

  for (const item of items) {
    if (item.type !== type) continue;

    for (const genre of item.genres) {
      const key = genre.trim().toLocaleLowerCase();
      if (!key) continue;

      const existing = genreCounts.get(key);
      genreCounts.set(key, {
        name: existing?.name ?? genre.trim(),
        count: (existing?.count ?? 0) + 1,
      });
    }
  }

  return [...genreCounts.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 12)
    .map(({ name }) => name);
}

function getOwnedCatalogIds(
  items: MediaItem[],
  type: MediaType,
  source: "anilist" | "steam",
): string[] {
  return items
    .filter(
      (item) =>
        item.type === type && item.source === source && item.sourceId !== null,
    )
    .map((item) => item.sourceId)
    .filter((sourceId): sourceId is string => sourceId !== null)
    .slice(0, 200);
}

function DiscoveryShelf({
  items,
  onAdd,
  libraryLoading,
}: {
  items: MediaItem[];
  onAdd: (entry: MediaCreateInput) => Promise<void>;
  libraryLoading: boolean;
}) {
  const [activeType, setActiveType] = useState<MediaType>("anime");
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data: CatalogDiscovery | null;
    error: string | null;
  } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const animeSeeds = useMemo(
    () => getLibrarySeeds(items, "anime", "anilist"),
    [items],
  );
  const gameSeeds = useMemo(
    () => getLibrarySeeds(items, "game", "steam"),
    [items],
  );
  const animeGenres = useMemo(() => getLibraryGenres(items, "anime"), [items]);
  const gameGenres = useMemo(() => getLibraryGenres(items, "game"), [items]);
  const ownedAnimeIds = useMemo(
    () => getOwnedCatalogIds(items, "anime", "anilist"),
    [items],
  );
  const ownedGameIds = useMemo(
    () => getOwnedCatalogIds(items, "game", "steam"),
    [items],
  );
  const requestKey = JSON.stringify([
    animeSeeds,
    gameSeeds,
    animeGenres,
    gameGenres,
    ownedAnimeIds,
    ownedGameIds,
    refreshKey,
  ]);
  const currentResult = result?.key === requestKey ? result : null;

  useEffect(() => {
    if (libraryLoading) return;

    const controller = new AbortController();
    const parameters = new URLSearchParams();
    if (animeSeeds.length > 0) parameters.set("animeSeeds", animeSeeds.join(","));
    if (gameSeeds.length > 0) parameters.set("gameSeeds", gameSeeds.join(","));
    if (animeGenres.length > 0) {
      parameters.set("animeGenres", animeGenres.join(","));
    }
    if (gameGenres.length > 0) {
      parameters.set("gameGenres", gameGenres.join(","));
    }
    if (ownedAnimeIds.length > 0) {
      parameters.set("ownedAnimeIds", ownedAnimeIds.join(","));
    }
    if (ownedGameIds.length > 0) {
      parameters.set("ownedGameIds", ownedGameIds.join(","));
    }

    void fetch(`/api/discover?${parameters.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(await getApiError(response));
        return discoveryResponseSchema.parse(await response.json());
      })
      .then((data) => setResult({ key: requestKey, data, error: null }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            data: null,
            error:
              cause instanceof Error
                ? cause.message
                : "Could not load discovery picks.",
          });
        }
      });

    return () => controller.abort();
  }, [
    animeGenres,
    animeSeeds,
    gameGenres,
    gameSeeds,
    libraryLoading,
    ownedAnimeIds,
    ownedGameIds,
    requestKey,
  ]);

  const data = currentResult?.data ?? null;
  const discoveryType = activeType === "anime" ? "anime" : "games";
  const recommendations = data?.[discoveryType] ?? [];
  const savedKeys = new Set(
    items.map((item) => `${item.type}:${item.source}:${item.sourceId}`),
  );
  const newRecommendations = recommendations.filter(
    (recommendation) =>
      !savedKeys.has(
        `${recommendation.type}:${recommendation.source}:${recommendation.sourceId}`,
      ),
  );
  const loading = libraryLoading || currentResult === null;
  const activeError =
    data?.errors[discoveryType] ?? currentResult?.error ?? null;

  async function addRecommendation(recommendation: CatalogResult) {
    setSavingId(recommendation.sourceId);
    setAddError(null);
    try {
      await onAdd({
        title: recommendation.title,
        type: recommendation.type,
        source: recommendation.source,
        sourceId: recommendation.sourceId,
        coverImage: recommendation.coverImage,
        status: "planned",
        progress: 0,
        totalUnits: recommendation.totalUnits,
        score: null,
        genres: recommendation.genres,
      });
    } catch (cause) {
      setAddError(
        cause instanceof Error ? cause.message : "Could not add this title.",
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="discovery-section" aria-label="Discover anime and games">
      <div className="section-heading discovery-heading">
        <div>
          <div className="eyebrow section-eyebrow"><span className="eyebrow-line" /> A NEW ADVENTURE AWAITS</div>
          <h2>Discover<span className="heading-period">.</span></h2>
        </div>
        <div className="discovery-switch" role="group" aria-label="Choose discovery category">
          <Button
            type="button"
            variant="outline"
            className={activeType === "anime" ? "discovery-switch-active" : ""}
            aria-pressed={activeType === "anime"}
            onClick={() => setActiveType("anime")}
          >
            <Clapperboard size={14} /> Anime
          </Button>
          <Button
            type="button"
            variant="outline"
            className={activeType === "game" ? "discovery-switch-active" : ""}
            aria-pressed={activeType === "game"}
            onClick={() => setActiveType("game")}
          >
            <Gamepad2 size={14} /> Games
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setRefreshKey((value) => value + 1)}
            aria-label="Refresh discovery picks"
            title="Refresh picks"
          >
            <Activity size={15} />
          </Button>
        </div>
      </div>

      <Card className="discovery-panel">
        <CardContent>
          <div className="discovery-intro">
            <div className="discovery-intro-icon"><Sparkles size={16} /></div>
            <div>
              <strong>
                {activeType === "anime"
                  ? data?.animeSource === "recommendations"
                    ? "Based on your anime library"
                    : data?.animeSource === "genre-matches"
                      ? "Matched to your anime genres"
                      : "Popular on AniList"
                  : data?.gamesSource === "library-match"
                    ? "Inspired by your game library"
                    : "New releases on Steam"}
              </strong>
              <span>
                {activeType === "anime"
                  ? data?.animeSource === "recommendations"
                    ? "Recommendations blend up to three favorite or top-rated titles. Adult anime is excluded."
                    : data?.animeSource === "genre-matches"
                      ? "Matched against genres in your library. AniList adult titles are excluded."
                      : "Popular AniList picks, filtered to exclude adult titles."
                  : data?.gamesSource === "library-match"
                    ? "Steam releases matching genres in your collection. 18+, Adult Only, and sexually explicit titles are excluded."
                    : "New Steam releases, filtered to exclude 18+, Adult Only, and sexually explicit titles."}
              </span>
            </div>
            <span className="discovery-attribution">
              {activeType === "anime" ? "ANILIST" : "STEAM"}
            </span>
          </div>

          {loading ? (
            <div
              className="discovery-grid"
              data-media-type={activeType}
              aria-label="Loading discovery picks"
            >
              {Array.from({ length: 4 }, (_, index) => (
                <div className="discovery-skeleton" key={index}>
                  <Skeleton className="discovery-skeleton-image" />
                  <Skeleton className="skeleton-line" />
                  <Skeleton className="skeleton-short" />
                </div>
              ))}
            </div>
          ) : activeError ? (
            <div className="discovery-empty" role="status">
              <AlertCircle size={17} />
              <span>{activeError}</span>
              <Button
                type="button"
                variant="outline"
                className="button-outline"
                onClick={() => setRefreshKey((value) => value + 1)}
              >
                Try again
              </Button>
            </div>
          ) : newRecommendations.length === 0 ? (
            <div className="discovery-empty">
              <Check size={17} />
              <span>No fresh picks are available right now. Try refreshing for more.</span>
            </div>
          ) : (
            <div className="discovery-grid" data-media-type={activeType}>
              {newRecommendations.slice(0, 6).map((recommendation, index) => (
                <DiscoveryCard
                  key={`${recommendation.source}:${recommendation.sourceId}`}
                  recommendation={recommendation}
                  saving={savingId === recommendation.sourceId}
                  onAdd={() => void addRecommendation(recommendation)}
                  index={index}
                />
              ))}
            </div>
          )}
          {addError && <p className="card-error discovery-error" role="alert">{addError}</p>}
        </CardContent>
      </Card>
    </section>
  );
}

export default function Tracker({
  page = "overview",
  userEmail,
}: {
  page?: TrackerPage;
  userEmail: string;
}) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<MediaType>("game");
  const [statusFilter, setStatusFilter] = useState<MediaStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [isAdding, setIsAdding] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);
  const [currentYear, setCurrentYear] = useState<number | null>(null);
  const activeFilter: MediaType =
    page === "games"
      ? "game"
      : page === "anime"
        ? "anime"
        : page === "movies"
          ? "movie"
          : page === "series"
            ? "series"
            : filter;
  const pageLabel = {
    overview: "Overview",
    library: "My library",
    games: "Games",
    anime: "Anime",
    movies: "Movies",
    series: "Web series",
    discover: "Discover",
    profile: "Your profile",
  }[page];
  const showLibrary =
    page === "library" || page === "games" || page === "anime" || page === "movies" || page === "series";

  const loadLibrary = useCallback(async () => {
    const response = await fetch("/api/library");
    if (!response.ok) {
      throw new Error(await getApiError(response));
    }

    return mediaListResponseSchema.parse(await response.json()).items;
  }, []);

  const refreshLibrary = useCallback(async () => {
    setLoading(true);

    try {
      setItems(await loadLibrary());
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Could not load your library.",
      );
    } finally {
      setLoading(false);
    }
  }, [loadLibrary]);

  useEffect(() => {
    let active = true;

    void loadLibrary()
      .then((loadedItems) => {
        if (active) {
          setItems(loadedItems);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load your library.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadLibrary]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setCurrentYear(new Date().getFullYear());
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  const filteredItems = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();

    const filtered = items.filter((item) => {
      const matchesType = item.type === activeFilter;
      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;
      const matchesFavorite = !favoritesOnly || item.favorite;
      const matchesSearch =
        !normalizedSearch ||
        item.title.toLocaleLowerCase().includes(normalizedSearch) ||
        item.platform.toLocaleLowerCase().includes(normalizedSearch) ||
        item.notes.toLocaleLowerCase().includes(normalizedSearch) ||
        item.genres.some((genre) =>
          genre.toLocaleLowerCase().includes(normalizedSearch),
        );

      return matchesType && matchesStatus && matchesFavorite && matchesSearch;
    });

    return filtered.sort((a, b) => {
      if (sortMode === "title") return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
      if (sortMode === "rating") return (b.score ?? 0) - (a.score ?? 0);
      if (sortMode === "playtime") return b.playtimeHours - a.playtimeHours;
      if (sortMode === "progress") {
        const progressA = a.totalUnits ? a.progress / a.totalUnits : 0;
        const progressB = b.totalUnits ? b.progress / b.totalUnits : 0;
        return progressB - progressA;
      }
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
  }, [activeFilter, favoritesOnly, items, search, sortMode, statusFilter]);

  const completedCount = items.filter(
    (item) => item.status === "completed",
  ).length;
  const inProgressCount = items.filter(
    (item) => item.status === "playing" || item.status === "watching",
  ).length;
  const ratedItems = items.filter((item) => item.score !== null);
  const averageScore =
    ratedItems.length === 0
      ? "—"
      : (
          ratedItems.reduce((total, item) => total + (item.score ?? 0), 0) /
          ratedItems.length
        ).toFixed(1);
  const animeCount = items.filter((item) => item.type === "anime").length;
  const gameCount = items.filter((item) => item.type === "game").length;
  const movieCount = items.filter((item) => item.type === "movie").length;
  const seriesCount = items.filter((item) => item.type === "series").length;
  const selectedCollectionCount =
    activeFilter === "game"
      ? gameCount
      : activeFilter === "anime"
        ? animeCount
        : activeFilter === "movie"
          ? movieCount
          : seriesCount;
  const ownedGames = items.filter(
    (item) => item.type === "game" && item.purchases.length > 0,
  ).length;
  const ownedCopies = items.reduce(
    (total, item) => total + (item.type === "game" ? item.purchases.length : 0),
    0,
  );
  const collectionLevel = Math.floor(items.length / 10) + 1;
  const collectionLevelProgress = (items.length % 10) * 10;
  const titlesToNextLevel = 10 - (items.length % 10);
  const completedThisYear = items.filter(
    (item) =>
      currentYear !== null &&
      item.status === "completed" &&
      item.completedAt !== null &&
      new Date(item.completedAt).getFullYear() === currentYear,
  ).length;
  const totalPlaytime = items.reduce((total, item) => total + item.playtimeHours, 0);
  const genreCounts = items.reduce<Record<string, number>>((counts, item) => {
    item.genres.forEach((genre) => {
      counts[genre] = (counts[genre] ?? 0) + 1;
    });
    return counts;
  }, {});
  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4);
  const maxGenreCount = Math.max(1, ...topGenres.map(([, count]) => count));

  async function addItem(entry: MediaCreateInput) {
    const response = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
    });

    if (!response.ok) {
      throw new Error(await getApiError(response));
    }

    const body = mediaItemResponseSchema.parse(await response.json());
    setItems((current) => [body.item, ...current]);
    setFilter(body.item.type);
    setNotice(`${body.item.title} was added to your library.`);
    setIsAdding(false);
  }

  async function updateItem(id: string, update: MediaUpdate) {
    const response = await fetch(`/api/library/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    });

    if (!response.ok) {
      throw new Error(await getApiError(response));
    }

    const body = mediaItemResponseSchema.parse(await response.json());
    setItems((current) =>
      current.map((item) => (item.id === id ? body.item : item)),
    );
    setSelectedItem((current) => (current?.id === id ? body.item : current));
    setNotice("Your library entry was updated.");
  }

  async function removeItem(item: MediaItem) {
    if (!window.confirm(`Remove "${item.title}" from your library?`)) {
      return;
    }

    const response = await fetch(`/api/library/${item.id}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error(await getApiError(response));
    }

    setItems((current) => current.filter((entry) => entry.id !== item.id));
    setSelectedItem((current) => (current?.id === item.id ? null : current));
    setNotice(`${item.title} was removed from your library.`);
  }

  async function importBackup(backup: unknown) {
    const response = await fetch("/api/library/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(backup),
    });

    if (!response.ok) {
      throw new Error(await getApiError(response));
    }

    const result = mediaBackupImportResponseSchema.parse(await response.json());
    await refreshLibrary();
    setNotice(
      `Backup restored: ${result.imported} added, ${result.skipped} already in your library.`,
    );
    return result;
  }

  function pickRandomTitle() {
    const candidates = items.filter(
      (item) =>
        item.type === activeFilter &&
        item.status !== "completed" &&
        item.status !== "dropped",
    );

    if (candidates.length === 0) {
      setNotice("Add a planned or in-progress title to use the random picker.");
      return;
    }

    setSelectedItem(candidates[Math.floor(Math.random() * candidates.length)]);
  }

  useEffect(() => {
    if (!notice) return;

    const timeoutId = window.setTimeout(() => setNotice(null), 3600);
    return () => window.clearTimeout(timeoutId);
  }, [notice]);

  return (
    <TooltipProvider>
      <SidebarProvider
        className="app-shell"
        defaultOpen
        style={
          {
            "--sidebar-width": "15rem",
            "--sidebar-width-icon": "3.5rem",
          } as CSSProperties
        }
      >
        <Sidebar variant="inset" collapsible="icon" className="gamer-sidebar">
          <SidebarHeader>
            <Link className="brand" href="/" aria-label="Afterglow home" title="Afterglow">
              <span className="brand-mark">
                <Gamepad2 size={19} strokeWidth={2.2} />
              </span>
              <span className="brand-copy">
                afterglow<span className="brand-period">.</span>
                <span className="brand-caption">GAME & ANIME LOGBOOK</span>
              </span>
            </Link>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>YOUR SPACE</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      render={<Link href="/" aria-current={page === "overview" ? "page" : undefined} />}
                      isActive={page === "overview"}
                      tooltip="Overview"
                    >
                      <LayoutDashboard />
                      <span>Overview</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      render={<Link href="/library" aria-current={page === "library" ? "page" : undefined} />}
                      isActive={page === "library"}
                      tooltip="My library"
                    >
                      <Library />
                      <span>My library</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge>{items.length}</SidebarMenuBadge>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup>
              <SidebarGroupLabel>COLLECTIONS</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      render={<Link href="/games" aria-current={page === "games" ? "page" : undefined} />}
                      isActive={page === "games"}
                      tooltip="Games"
                    >
                      <Gamepad2 />
                      <span>Games</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge>{gameCount}</SidebarMenuBadge>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      render={<Link href="/anime" aria-current={page === "anime" ? "page" : undefined} />}
                      isActive={page === "anime"}
                      tooltip="Anime"
                    >
                      <Clapperboard />
                      <span>Anime</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge>{animeCount}</SidebarMenuBadge>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      render={<Link href="/movies" aria-current={page === "movies" ? "page" : undefined} />}
                      isActive={page === "movies"}
                      tooltip="Movies"
                    >
                      <Clapperboard />
                      <span>Movies</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge>{movieCount}</SidebarMenuBadge>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      render={<Link href="/series" aria-current={page === "series" ? "page" : undefined} />}
                      isActive={page === "series"}
                      tooltip="Web series"
                    >
                      <TvMinimalPlay />
                      <span>Web series</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge>{seriesCount}</SidebarMenuBadge>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup>
              <SidebarGroupLabel>DISCOVERY</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      render={<Link href="/discover" aria-current={page === "discover" ? "page" : undefined} />}
                      isActive={page === "discover"}
                      tooltip="Discover"
                    >
                      <Sparkles />
                      <span>Discover</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup>
              <SidebarGroupLabel>YOUR PLAYER PROFILE</SidebarGroupLabel>
              <SidebarGroupContent>
                <div className="sidebar-note">
                  <div className="sidebar-note-top">
                    <span>COLLECTION XP</span>
                    <Sparkles size={13} />
                  </div>
                  <strong>Level {collectionLevel.toString().padStart(2, "0")} · World hopper</strong>
                  <div className="collection-meter" aria-label="Collection level progress">
                    <span style={{ width: `${collectionLevelProgress}%` }} />
                  </div>
                  <p>{titlesToNextLevel} more {titlesToNextLevel === 1 ? "title" : "titles"} to level up.</p>
                </div>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter>
            <AccountControls email={userEmail} isActive={page === "profile"} />
          </SidebarFooter>
          <SidebarRail />
        </Sidebar>

        <SidebarInset
          className={`gamer-main${page === "overview" ? " gamer-main-overview" : ""}`}
        >
        <header className="topbar">
          <div className="topbar-left">
            <SidebarTrigger aria-label="Toggle navigation" />
            <div className="breadcrumbs">
              <span>PLAYER 01</span>
              <span className="breadcrumb-slash">/</span>
              <span className="breadcrumb-current">{pageLabel}</span>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="sync-status"><span className="sync-dot" /> LOCAL SAVE ACTIVE</span>
            {page !== "profile" && (
              <Button className="button-primary" onClick={() => setIsAdding(true)}>
                <Plus size={16} />
                <span>Add to library</span>
              </Button>
            )}
          </div>
        </header>

        <div className={`dashboard${page === "overview" ? " dashboard-overview" : ""}`}>
          {loadError && (
            <div className="connection-banner" role="alert">
              <AlertCircle size={18} />
              <div>
                <strong>Your library could not connect.</strong>
                <span>{loadError} Start MongoDB with <code>docker compose up -d</code>, then retry.</span>
              </div>
              <Button variant="outline" size="icon-sm" className="button-outline" onClick={() => void refreshLibrary()} aria-label="Retry connection">
                <Activity size={15} />
              </Button>
            </div>
          )}

          {page === "overview" && (
            <>
          <section className="welcome-panel">
            <div className="welcome-copy">
              <div className="eyebrow"><span className="eyebrow-line" /> PRESS START // PLAYER 01</div>
              <h1>Your worlds.<br /><span>Your story.</span></h1>
              <p>Track every game, anime, movie, and series you love.<br className="desktop-break" /> One personal logbook. Every story.</p>
              <Button className="button-dark" onClick={() => setIsAdding(true)}>
                <Plus size={17} />
                Add to your logbook
                <ArrowUpRight size={15} className="button-arrow" />
              </Button>
              <div className="welcome-footnote"><span className="tiny-spark">✳</span> EVERY RUN. EVERY EPISODE. YOUR HISTORY.</div>
            </div>
            <div className="welcome-art" aria-hidden="true">
              <HeroPortal />
              <div className="art-label art-label-top">PLAYER <span>01</span></div>
              <div className="art-label art-label-bottom">SAVE YOUR RUN<br />KEEP THE STORY</div>
              <div className="art-stamp"><span>LEVEL<br />UP</span><Sparkles size={18} /></div>
            </div>
            <div className="welcome-index">SAVE FILE <span>·</span> 001</div>
          </section>

          <section className="stats-grid" aria-label="Library statistics">
            <Card className="stat-card stat-card-lilac" onPointerMove={updatePointerTilt} onPointerLeave={resetPointerTilt}>
              <CardContent className="stat-content">
              <div className="stat-topline"><span>COLLECTED</span><Library size={16} /></div>
              <div className="stat-number">{loading ? "—" : items.length.toString().padStart(2, "0")}<span className="stat-out-of"> TITLES</span></div>
              <div className="stat-caption">across every world</div>
              <div className="stat-decoration stat-decoration-ring" />
              </CardContent>
            </Card>
            <Card className="stat-card stat-card-peach" onPointerMove={updatePointerTilt} onPointerLeave={resetPointerTilt}>
              <CardContent className="stat-content">
              <div className="stat-topline"><span>COMPLETED</span><CircleCheck size={16} /></div>
              <div className="stat-number">{loading ? "—" : completedCount.toString().padStart(2, "0")}</div>
              <div className="stat-caption">finished adventures</div>
              <div className="stat-decoration stat-decoration-check">✓</div>
              </CardContent>
            </Card>
            <Card className="stat-card stat-card-mint" onPointerMove={updatePointerTilt} onPointerLeave={resetPointerTilt}>
              <CardContent className="stat-content">
              <div className="stat-topline"><span>IN PROGRESS</span><Activity size={16} /></div>
              <div className="stat-number">{loading ? "—" : inProgressCount.toString().padStart(2, "0")}</div>
              <div className="stat-caption">currently in rotation</div>
              <div className="stat-decoration stat-decoration-spark">✳</div>
              </CardContent>
            </Card>
            <Card className="stat-card stat-card-yellow" onPointerMove={updatePointerTilt} onPointerLeave={resetPointerTilt}>
              <CardContent className="stat-content">
              <div className="stat-topline"><span>YOUR AVERAGE</span><Star size={16} /></div>
              <div className="stat-number">{loading ? "—" : averageScore}<span className="stat-out-of"> / 10</span></div>
              <div className="stat-caption">from {ratedItems.length} player ratings</div>
              <div className="stat-decoration stat-decoration-star">✳</div>
              </CardContent>
            </Card>
          </section>

          <section className="insights-grid" aria-label="Player insights">
            <Card className="insight-card insight-time" onPointerMove={updatePointerTilt} onPointerLeave={resetPointerTilt}>
              <CardContent>
                <div className="insight-topline"><span>TIME INVESTED</span><Clock3 size={15} /></div>
                <strong className="insight-number">{formatHours(totalPlaytime)}<small> logged</small></strong>
                <p>Across {gameCount} {gameCount === 1 ? "game" : "games"} in your collection.</p>
              </CardContent>
            </Card>
            <Card className="insight-card insight-completion" onPointerMove={updatePointerTilt} onPointerLeave={resetPointerTilt}>
              <CardContent>
                <div className="insight-topline"><span>COMPLETION RATE</span><Trophy size={15} /></div>
                <strong className="insight-number">{items.length ? `${Math.round((completedCount / items.length) * 100)}%` : "—"}</strong>
                <div className="insight-progress"><span style={{ width: `${items.length ? (completedCount / items.length) * 100 : 0}%` }} /></div>
                <p>{completedThisYear} {completedThisYear === 1 ? "title" : "titles"} completed in {currentYear ?? "the current year"}.</p>
              </CardContent>
            </Card>
            <Card className="insight-card insight-owned" onPointerMove={updatePointerTilt} onPointerLeave={resetPointerTilt}>
              <CardContent>
                <div className="insight-topline"><span>OWNED GAMES</span><ShoppingBag size={15} /></div>
                <strong className="insight-number">{loading ? "—" : ownedGames.toString().padStart(2, "0")}</strong>
                <p>{ownedCopies} {ownedCopies === 1 ? "copy" : "copies"} tracked across your storefronts.</p>
              </CardContent>
            </Card>
            <Card className="insight-card insight-genres" onPointerMove={updatePointerTilt} onPointerLeave={resetPointerTilt}>
              <CardContent>
                <div className="insight-topline"><span>YOUR GENRE DNA</span><BarChart3 size={15} /></div>
                {topGenres.length > 0 ? (
                  <div className="genre-insights">
                    {topGenres.map(([genre, count]) => (
                      <div className="genre-insight-row" key={genre}>
                        <span>{genre}</span>
                        <div className="genre-insight-track"><span style={{ width: `${(count / maxGenreCount) * 100}%` }} /></div>
                        <strong>{count}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="insight-empty">Catalog genres will shape your profile as you add titles.</p>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="dashboard-shortcuts" aria-label="Explore Afterglow">
            <Link
              className="dashboard-shortcut shortcut-games"
              href="/games"
              onPointerMove={updatePointerTilt}
              onPointerLeave={resetPointerTilt}
            >
              <span className="dashboard-shortcut-icon"><Gamepad2 size={19} /></span>
              <span className="dashboard-shortcut-copy">
                <strong>Games library</strong>
                <small>{gameCount} {gameCount === 1 ? "game" : "games"} in your collection</small>
              </span>
              <ArrowUpRight size={17} />
            </Link>
            <Link
              className="dashboard-shortcut shortcut-anime"
              href="/anime"
              onPointerMove={updatePointerTilt}
              onPointerLeave={resetPointerTilt}
            >
              <span className="dashboard-shortcut-icon"><Clapperboard size={19} /></span>
              <span className="dashboard-shortcut-copy">
                <strong>Anime library</strong>
                <small>{animeCount} series tracked</small>
              </span>
              <ArrowUpRight size={17} />
            </Link>
            <Link
              className="dashboard-shortcut shortcut-movies"
              href="/movies"
              onPointerMove={updatePointerTilt}
              onPointerLeave={resetPointerTilt}
            >
              <span className="dashboard-shortcut-icon"><Clapperboard size={19} /></span>
              <span className="dashboard-shortcut-copy">
                <strong>Movies library</strong>
                <small>{movieCount} {movieCount === 1 ? "movie" : "movies"} watched</small>
              </span>
              <ArrowUpRight size={17} />
            </Link>
            <Link
              className="dashboard-shortcut shortcut-series"
              href="/series"
              onPointerMove={updatePointerTilt}
              onPointerLeave={resetPointerTilt}
            >
              <span className="dashboard-shortcut-icon"><TvMinimalPlay size={19} /></span>
              <span className="dashboard-shortcut-copy">
                <strong>Web series library</strong>
                <small>{seriesCount} {seriesCount === 1 ? "series" : "series"} tracked</small>
              </span>
              <ArrowUpRight size={17} />
            </Link>
            <Link
              className="dashboard-shortcut shortcut-discover"
              href="/discover"
              onPointerMove={updatePointerTilt}
              onPointerLeave={resetPointerTilt}
            >
              <span className="dashboard-shortcut-icon"><Sparkles size={19} /></span>
              <span className="dashboard-shortcut-copy">
                <strong>Find your next favorite</strong>
                <small>Personalized picks from your library</small>
              </span>
              <ArrowUpRight size={17} />
            </Link>
          </section>
            </>
          )}

          {page === "discover" && (
            <DiscoveryShelf
              items={items}
              onAdd={addItem}
              libraryLoading={loading}
            />
          )}

          {showLibrary && (
            <>
          <div className="section-heading" id="library">
            <div>
              <div className="eyebrow section-eyebrow"><span className="eyebrow-line" /> YOUR QUEST LOG</div>
              <h2>
                {page === "library"
                  ? "Your library"
                  : activeFilter === "game"
                    ? "Your games"
                    : activeFilter === "anime"
                      ? "Your anime"
                      : activeFilter === "movie"
                        ? "Your movies"
                        : "Your web series"}
                <span className="heading-period">.</span>
              </h2>
            </div>
            <div className="section-actions">
              <Button variant="outline" className="button-outline" onClick={pickRandomTitle}>
                <Shuffle size={14} /> Surprise me
              </Button>
              <Button variant="outline" className="button-outline" onClick={() => setIsToolsOpen(true)}>
                <Download size={14} /> Data tools
              </Button>
              <Button variant="outline" className="button-outline" onClick={() => setIsAdding(true)}>
                Add title <Plus size={15} />
              </Button>
            </div>
          </div>

          <section className="library-panel" aria-label="Your library">
            <div className="library-toolbar">
              {page === "library" && <Tabs
                className="filter-tabs-root"
                value={filter}
                onValueChange={(value) => {
                  if (value === "game" || value === "anime" || value === "movie" || value === "series") setFilter(value);
                }}
              >
                <TabsList className="filter-tabs" aria-label="Filter by collection">
                  <TabsTrigger className="filter-tab" value="game">
                    Games <span>{gameCount}</span>
                  </TabsTrigger>
                  <TabsTrigger className="filter-tab" value="anime">
                    Anime <span>{animeCount}</span>
                  </TabsTrigger>
                  <TabsTrigger className="filter-tab" value="movie">
                    Movies <span>{movieCount}</span>
                  </TabsTrigger>
                  <TabsTrigger className="filter-tab" value="series">
                    Web series <span>{seriesCount}</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>}
              <div className="library-controls">
                <div className="library-search">
                  <Search size={16} />
                  <Input
                    className="search-input"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search titles, genres, notes..."
                    aria-label="Search your library"
                  />
                  {search && <Button variant="ghost" size="icon-xs" onClick={() => setSearch("")} aria-label="Clear search"><X size={13} /></Button>}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className={`favorite-filter ${favoritesOnly ? "favorite-filter-active" : ""}`}
                  aria-pressed={favoritesOnly}
                  onClick={() => setFavoritesOnly((value) => !value)}
                >
                  <Heart size={14} fill={favoritesOnly ? "currentColor" : "none"} />
                  Favorites
                </Button>
                <div className="status-select-wrap">
                  <span className="sr-only">Filter by status</span>
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => {
                      if (value === "all" || isMediaStatus(value)) {
                        setStatusFilter(value);
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Filter by status">
                      <SelectValue placeholder="All statuses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All statuses</SelectItem>
                      {STATUSES.map((status) => (
                        <SelectItem key={status.value} value={status.value}>{status.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sort-select-wrap">
                  <Select
                    value={sortMode}
                    onValueChange={(value) => {
                      if (isSortMode(value)) setSortMode(value);
                    }}
                  >
                    <SelectTrigger aria-label="Sort library">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SORT_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="view-toggle" role="group" aria-label="Library layout">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className={viewMode === "grid" ? "view-toggle-active" : ""}
                    aria-label="Grid view"
                    aria-pressed={viewMode === "grid"}
                    onClick={() => setViewMode("grid")}
                  >
                    <LayoutGrid size={15} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className={viewMode === "list" ? "view-toggle-active" : ""}
                    aria-label="List view"
                    aria-pressed={viewMode === "list"}
                    onClick={() => setViewMode("list")}
                  >
                    <List size={15} />
                  </Button>
                </div>
              </div>
            </div>

            {loading ? (
              <div className={`media-grid ${viewMode === "list" ? "media-list" : ""}`} aria-label="Loading titles">
                {Array.from({ length: 4 }, (_, index) => (
                  <Card className="media-card media-skeleton" key={index}>
                    <Skeleton className="skeleton-cover" />
                    <CardContent className="media-card-body">
                      <Skeleton className="skeleton-line" />
                      <Skeleton className="skeleton-short" />
                      <Skeleton className="skeleton-footer" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">{items.length === 0 ? <BookmarkPlus size={24} /> : <SearchX size={24} />}</div>
                <h3>
                  {items.length === 0
                    ? "Your quest log is empty."
                    : selectedCollectionCount === 0
                      ? `No ${activeFilter === "game" ? "games" : activeFilter === "anime" ? "anime" : activeFilter === "movie" ? "movies" : "web series"} yet.`
                      : "No titles found."}
                </h3>
                <p>
                  {items.length === 0
                    ? "Search your catalogs or add movies and web series manually to start building your personal archive."
                    : selectedCollectionCount === 0
                      ? `Add ${activeFilter === "game" ? "a game" : activeFilter === "anime" ? "an anime title" : activeFilter === "movie" ? "a movie" : "a web series"} to start this collection.`
                      : "Try another search or filter, or add a new title to your logbook."}
                </p>
                <Button variant="outline" className="button-outline" onClick={() => setIsAdding(true)}>
                  <Plus size={16} /> Explore catalog
                </Button>
              </div>
            ) : (
              <div className={`media-grid ${viewMode === "list" ? "media-list" : ""}`}>
                {filteredItems.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    onUpdate={(update) => updateItem(item.id, update)}
                    onRemove={() => removeItem(item)}
                    onSelect={() => setSelectedItem(item)}
                  />
                ))}
              </div>
            )}
          </section>
            </>
          )}

          {page === "profile" && <ProfileSettings email={userEmail} />}

          <footer className="footer-note">
            <span><Sparkles size={14} /> PERSONAL SAVE FILE · LOCAL DATABASE</span>
            <span>KEEP PLAYING. KEEP WATCHING.</span>
          </footer>
        </div>
        </SidebarInset>

        {notice && <div className="toast" role="status"><Check size={16} />{notice}</div>}
        <AddDialog open={isAdding} onClose={() => setIsAdding(false)} onAdd={addItem} />
        <DataToolsDialog
          open={isToolsOpen}
          items={items}
          onClose={() => setIsToolsOpen(false)}
          onImport={importBackup}
        />
        <DetailsDialog
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onUpdate={(update) => selectedItem ? updateItem(selectedItem.id, update) : Promise.resolve()}
        />
      </SidebarProvider>
    </TooltipProvider>
  );
}

function MediaCard({
  item,
  onUpdate,
  onRemove,
  onSelect,
}: {
  item: MediaItem;
  onUpdate: (update: MediaUpdate) => Promise<void>;
  onRemove: () => Promise<void>;
  onSelect: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [imageFallback, setImageFallback] = useState<{
    key: string;
    mode: "fallback" | "none";
  } | null>(null);
  const coverKey = `${item.id}:${item.coverImage ?? ""}`;
  const steamPortrait = getSteamPortraitCover(item.source, item.sourceId);
  const coverMode =
    imageFallback?.key === coverKey ? imageFallback.mode : "preferred";
  const coverImage =
    coverMode === "none"
      ? null
      : coverMode === "fallback"
        ? item.coverImage
        : steamPortrait ?? item.coverImage;
  const coverOrientation =
    item.type === "game" && item.source === "steam" && coverMode === "fallback"
      ? "landscape"
      : "portrait";

  async function save(update: Partial<MediaItem>) {
    setSaving(true);
    setActionError(null);
    try {
      await onUpdate(update);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not update this entry.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setActionError(null);
    try {
      await onRemove();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not remove this entry.");
    }
  }

  const progressPercent =
    item.totalUnits && item.totalUnits > 0
      ? Math.min((item.progress / item.totalUnits) * 100, 100)
      : 0;

  return (
    <Card
      className="media-card"
      onPointerMove={updatePointerTilt}
      onPointerLeave={resetPointerTilt}
    >
      <div
        className={`media-cover ${item.type === "anime" ? "media-cover-anime" : item.type === "game" ? "media-cover-game" : item.type === "series" ? "media-cover-series" : "media-cover-movie"}`}
        data-cover-orientation={coverOrientation}
      >
        {coverImage ? (
          <Image
            src={coverImage}
            alt={`Cover art for ${item.title}`}
            fill
            sizes="(max-width: 700px) 44vw, (max-width: 1100px) 30vw, 220px"
            unoptimized
            onError={() => {
              const nextMode =
                coverMode === "preferred" && steamPortrait && item.coverImage
                  ? "fallback"
                  : "none";
              setImageFallback({ key: coverKey, mode: nextMode });
            }}
          />
        ) : (
          <div className="cover-placeholder">
            {item.type === "game"
              ? <Gamepad2 size={32} />
              : item.type === "series"
                ? <TvMinimalPlay size={32} />
                : <Clapperboard size={32} />}
          </div>
        )}
        <Badge className="cover-type">
          {item.type === "anime" ? "ANIME" : item.type === "game" ? "GAME" : item.type === "movie" ? "MOVIE" : "WEB SERIES"}
        </Badge>
        {item.score !== null && <Badge className="cover-score"><Star size={12} fill="currentColor" />{item.score}</Badge>}
      </div>
      <CardContent className="media-card-body">
        <div className="media-title-row">
          <button
            type="button"
            className="media-title-button"
            title={`View details for ${item.title}`}
            onClick={onSelect}
          >
            {item.title}
          </button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={`card-favorite ${item.favorite ? "card-favorite-active" : ""}`}
            onClick={() => void save({ favorite: !item.favorite })}
            aria-label={item.favorite ? `Remove ${item.title} from favorites` : `Add ${item.title} to favorites`}
            aria-pressed={item.favorite}
            disabled={saving}
          >
            <Heart size={15} fill={item.favorite ? "currentColor" : "none"} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="card-delete"
            onClick={() => void remove()}
            aria-label={`Remove ${item.title}`}
            disabled={saving}
          >
            <Trash2 size={15} />
          </Button>
        </div>
        <div className="media-meta">
          <span className={`status-dot status-${item.status}`} />
          <div className="card-status-select">
            <span className="sr-only">Status for {item.title}</span>
            <Select
              value={item.status}
              onValueChange={(value) => {
                if (isMediaStatus(value)) void save({ status: value });
              }}
            >
              <SelectTrigger aria-label={`Status for ${item.title}`} disabled={saving}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((status) => (
                  <SelectItem key={status.value} value={status.value}>{status.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="meta-divider">·</span>
          <span>
            {item.source === "manual"
              ? "Your entry"
              : item.source === "anilist"
                ? "AniList"
                : item.source === "steam"
                  ? "Steam"
                  : item.source === "tmdb"
                    ? "TMDB"
                    : "TVmaze"}
          </span>
          {item.type === "game" && item.purchases.length > 0 && (
            <span className="owned-indicator"><ShoppingBag size={10} /> OWNED</span>
          )}
        </div>

        {item.totalUnits !== null && item.totalUnits > 0 && (
          <div className="progress-area">
            <div className="progress-copy">
              <span>{item.type === "anime" || item.type === "series" ? "EPISODES" : "PROGRESS"}</span>
              <span><strong>{item.progress}</strong> / {item.totalUnits}</span>
            </div>
            <Progress value={progressPercent} aria-label={`${progressPercent}% progress for ${item.title}`} />
            <div className="progress-actions">
              <span>{Math.round(progressPercent)}% explored</span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => void save({ progress: Math.min(item.progress + 1, item.totalUnits ?? item.progress + 1) })}
                disabled={saving || item.progress >= item.totalUnits}
                aria-label={`Add progress to ${item.title}`}
              >
                {saving ? <LoaderCircle size={13} className="spin" /> : <Plus size={13} />}
                <span>{item.type === "anime" || item.type === "series" ? "Episode" : "Progress"}</span>
              </Button>
            </div>
          </div>
        )}

        {item.genres.length > 0 && (
          <div className="genre-list">{item.genres.slice(0, 2).map((genre) => <Badge variant="outline" key={genre}>{genre}</Badge>)}</div>
        )}
        <div className="card-bottom">
          <span className="card-updated"><CalendarDays size={13} /> Added {new Date(item.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span>
          <div className="rating-select">
            <Star size={14} />
            <span className="sr-only">Your rating for {item.title}</span>
            <Select
              value={item.score === null ? "unrated" : String(item.score)}
              onValueChange={(value) => {
                if (value === "unrated") void save({ score: null });
                else if (value && /^\d+$/.test(value)) void save({ score: Number(value) });
              }}
            >
              <SelectTrigger aria-label={`Your rating for ${item.title}`} disabled={saving}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unrated">Rate</SelectItem>
                {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => (
                  <SelectItem value={String(score)} key={score}>{score} / 10</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {actionError && <p className="card-error" role="alert">{actionError}</p>}
      </CardContent>
    </Card>
  );
}

function DetailsDialog({
  item,
  onClose,
  onUpdate,
}: {
  item: MediaItem | null;
  onClose: () => void;
  onUpdate: (update: MediaUpdate) => Promise<void>;
}) {
  const [result, setResult] = useState<{
    key: string;
    details: MediaDetails | null;
    error: string | null;
  } | null>(null);
  const [reviewResult, setReviewResult] = useState<{
    key: string;
    reviews: GameReviews | null;
    error: string | null;
  } | null>(null);
  const [imageFallback, setImageFallback] = useState<{
    key: string;
    mode: "fallback" | "none";
  } | null>(null);
  const [personalDraft, setPersonalDraft] = useState<PersonalDraft | null>(null);
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [personalError, setPersonalError] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const personal = item
    ? personalDraft?.id === item.id
      ? personalDraft
      : makePersonalDraft(item)
    : null;
  const personalErrorMessage =
    item && personalError?.id === item.id ? personalError.message : null;
  const itemId = item?.id ?? null;
  const itemType = item?.type ?? null;
  const source = item?.source ?? null;
  const sourceId = item?.sourceId ?? null;
  const requestKey =
    source !== null && source !== "manual" && sourceId !== null && itemType !== null
      ? `${itemType}:${sourceId}`
      : null;
  const reviewKey =
    source === "steam" && sourceId !== null && itemType === "game"
      ? `${source}:${sourceId}`
      : null;

  useEffect(() => {
    if (!requestKey || !sourceId || !itemType) return;

    const controller = new AbortController();
    const parameters = new URLSearchParams({
      type: itemType,
      id: sourceId,
    });

    void fetch(`/api/details?${parameters.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(await getApiError(response));
        return mediaDetailsResponseSchema.parse(await response.json()).details;
      })
      .then((loadedDetails) => {
        setResult({ key: requestKey, details: loadedDetails, error: null });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            details: null,
            error: cause instanceof Error
              ? cause.message
              : "Could not load catalog details.",
          });
        }
      });

    return () => controller.abort();
  }, [itemId, itemType, requestKey, sourceId]);

  useEffect(() => {
    if (!reviewKey || !sourceId) return;

    const controller = new AbortController();
    const parameters = new URLSearchParams({ id: sourceId });

    void fetch(`/api/reviews?${parameters.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(await getApiError(response));
        return gameReviewsResponseSchema.parse(await response.json());
      })
      .then((reviews) => setReviewResult({ key: reviewKey, reviews, error: null }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setReviewResult({
            key: reviewKey,
            reviews: null,
            error:
              cause instanceof Error
                ? cause.message
                : "Could not load Steam community reviews.",
          });
        }
      });

    return () => controller.abort();
  }, [reviewKey, sourceId]);

  function updatePersonalDraft(update: Partial<Omit<PersonalDraft, "id">>) {
    if (!item) return;

    setPersonalDraft((current) => ({
      ...(current?.id === item.id ? current : makePersonalDraft(item)),
      ...update,
    }));
    setPersonalError(null);
  }

  async function savePersonalDetails() {
    if (!item || !personal) return;
    const parsedPlaytime = Number(personal.playtimeHours);

    if (!Number.isFinite(parsedPlaytime) || parsedPlaytime < 0 || parsedPlaytime > 100_000) {
      setPersonalError({
        id: item.id,
        message: "Playtime must be between 0 and 100,000 hours.",
      });
      return;
    }

    setSavingPersonal(true);
    setPersonalError(null);

    try {
      await onUpdate({
        favorite: personal.favorite,
        platform: personal.platform,
        playtimeHours: parsedPlaytime,
        completedAt: personal.completedDate
          ? new Date(`${personal.completedDate}T00:00:00.000Z`).toISOString()
          : null,
        notes: personal.notes,
      });
      setPersonalDraft(null);
    } catch (cause) {
      setPersonalError({
        id: item.id,
        message: cause instanceof Error ? cause.message : "Could not save your personal details.",
      });
    } finally {
      setSavingPersonal(false);
    }
  }

  const currentResult = result?.key === requestKey ? result : null;
  const details = currentResult?.details ?? null;
  const error = currentResult?.error ?? null;
  const loading = requestKey !== null && currentResult === null;
  const currentReviewResult =
    reviewResult?.key === reviewKey ? reviewResult : null;
  const gameReviews = currentReviewResult?.reviews ?? null;
  const reviewError = currentReviewResult?.error ?? null;
  const reviewsLoading = reviewKey !== null && currentReviewResult === null;
  const displayTitle = details?.title ?? item?.title ?? "";
  const displayCover = details?.coverImage ?? item?.coverImage;
  const coverKey = `${item?.id ?? ""}:${displayCover ?? ""}`;
  const steamPortrait = item
    ? getSteamPortraitCover(item.source, item.sourceId)
    : null;
  const coverMode =
    imageFallback?.key === coverKey ? imageFallback.mode : "preferred";
  const detailCover =
    coverMode === "none"
      ? null
      : coverMode === "fallback"
        ? displayCover
        : steamPortrait ?? displayCover;
  const isAnime = item?.type === "anime";
  const isMovie = item?.type === "movie";
  const isSeries = item?.type === "series";
  const isGame = item?.type === "game";
  const statusLabel = item
    ? STATUSES.find((status) => status.value === item.status)?.label
    : null;

  return (
    <Dialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="dialog-content details-dialog" showCloseButton>
        {item && (
          <div className="detail-scroll">
            <div className="detail-banner">
              {details?.bannerImage && (
                <Image
                  src={details.bannerImage}
                  alt=""
                  fill
                  sizes="900px"
                  unoptimized
                />
              )}
              <div className="detail-hero-copy">
                <div className="detail-cover">
                  {detailCover ? (
                    <Image
                      src={detailCover}
                      alt={`Cover art for ${displayTitle}`}
                      fill
                      sizes="112px"
                      unoptimized
                      onError={() => {
                        const nextMode =
                          coverMode === "preferred" && steamPortrait && displayCover
                            ? "fallback"
                            : "none";
                        setImageFallback({ key: coverKey, mode: nextMode });
                      }}
                    />
                  ) : (
                    <div className="cover-placeholder">
                      {isGame
                        ? <Gamepad2 size={30} />
                        : isSeries
                          ? <TvMinimalPlay size={30} />
                          : <Clapperboard size={30} />}
                    </div>
                  )}
                </div>
                <div className="detail-heading-copy">
                  <div className="detail-badges">
                    <Badge>{isAnime ? "ANIME" : isGame ? "GAME" : isMovie ? "MOVIE" : "WEB SERIES"}</Badge>
                    <Badge variant="secondary">
                      {item.source === "manual"
                        ? "MANUAL ENTRY"
                        : item.source === "anilist"
                          ? "ANILIST CATALOG"
                          : item.source === "steam"
                            ? "STEAM CATALOG"
                            : item.source === "tmdb"
                              ? "TMDB CATALOG"
                              : "TVMAZE CATALOG"}
                    </Badge>
                  </div>
                  <DialogHeader>
                    <DialogTitle className="detail-title">{displayTitle}</DialogTitle>
                    <DialogDescription className="detail-subtitle">
                      {details?.subtitle ?? `${isAnime ? "Anime" : isGame ? "Game" : isMovie ? "Movie" : "Web series"} · ${item.source === "manual" ? "Personal entry" : "Catalog details & personal progress"}`}
                    </DialogDescription>
                  </DialogHeader>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="detail-loading" aria-label="Loading catalog details">
                <div className="detail-loading-row">
                  {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton className="detail-stat-skeleton" key={index} />
                  ))}
                </div>
                <Skeleton className="detail-text-skeleton" />
                <Skeleton className="detail-text-skeleton detail-text-short" />
              </div>
            ) : (
              <div className="detail-content">
                {error && (
                  <div className="details-error" role="alert">
                    <AlertCircle size={16} />
                    <span>{error} Showing the information saved in your library.</span>
                  </div>
                )}

                <section className="detail-stat-grid" aria-label="Title statistics">
                  {isAnime ? (
                    <>
                      <DetailStat icon={Star} label="AniList score" value={details?.averageScore === null || details?.averageScore === undefined ? "Not rated" : `${details.averageScore}%`} />
                      <DetailStat icon={TvMinimalPlay} label="Episodes" value={details?.episodes?.toLocaleString() ?? item.totalUnits?.toLocaleString() ?? "Unknown"} />
                      <DetailStat icon={Clock3} label="Episode length" value={details?.duration ? `${details.duration} min` : "Unknown"} />
                      <DetailStat icon={Users} label="Popularity" value={details?.popularity?.toLocaleString() ?? "Unknown"} />
                    </>
                  ) : isGame ? (
                    <>
                      <DetailStat icon={Gauge} label="Metacritic" value={details?.metacriticScore === null || details?.metacriticScore === undefined ? "Not rated" : `${details.metacriticScore} / 100`} />
                      <DetailStat icon={Users} label="Recommendations" value={details?.recommendations?.toLocaleString() ?? "Unknown"} />
                      <DetailStat icon={Tag} label="Store price" value={details?.price ?? "Not listed"} />
                      <DetailStat icon={Monitor} label="Platforms" value={details?.platforms.length ? details.platforms.join(", ") : "See store page"} />
                    </>
                  ) : (
                    <>
                      <DetailStat icon={Star} label="Your rating" value={item.score === null ? "Not rated" : `${item.score} / 10`} />
                      <DetailStat icon={isSeries ? TvMinimalPlay : Clapperboard} label={isSeries ? "Episodes" : "Format"} value={item.totalUnits?.toLocaleString() ?? (isSeries ? "Unknown" : "Feature film")} />
                      <DetailStat icon={Clock3} label="Added" value={new Date(item.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })} />
                      <DetailStat icon={Tag} label="Genres" value={item.genres.length ? item.genres.slice(0, 3).join(", ") : "Not set"} />
                    </>
                  )}
                </section>

                <section className="detail-section">
                  <h3><Library size={14} /> Your logbook entry</h3>
                  <div className="detail-meta-grid">
                    <DetailMeta label="Status" value={statusLabel ?? item.status} />
                    <DetailMeta label="Your rating" value={item.score === null ? "Not rated" : `${item.score} / 10`} />
                    <DetailMeta
                      label={isAnime || isSeries ? "Episode progress" : "Progress"}
                      value={item.totalUnits === null ? `${item.progress} recorded` : `${item.progress} / ${item.totalUnits}`}
                    />
                    <DetailMeta
                      label="Added to library"
                      value={new Date(item.createdAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}
                    />
                    <DetailMeta
                      label="Playtime"
                      value={formatHours(item.playtimeHours)}
                    />
                    <DetailMeta
                      label="Platform"
                      value={item.platform || "Not set"}
                    />
                    <DetailMeta
                      label="Completed"
                      value={item.completedAt
                        ? new Date(item.completedAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })
                        : "Not set"}
                    />
                  </div>
                </section>

                <section className="detail-section personal-editor">
                  <h3><Heart size={14} /> Personal details</h3>
                  <div className="detail-editor-grid">
                    <label>
                      <span>Platform / service</span>
                      <Input
                        value={personal?.platform ?? ""}
                        onChange={(event) => updatePersonalDraft({ platform: event.target.value })}
                        maxLength={80}
                        placeholder="PC, PlayStation, Crunchyroll..."
                      />
                    </label>
                    <label>
                      <span>Playtime in hours</span>
                      <Input
                        type="number"
                        value={personal?.playtimeHours ?? ""}
                        onChange={(event) => updatePersonalDraft({ playtimeHours: event.target.value })}
                        min="0"
                        max="100000"
                        step="0.5"
                      />
                    </label>
                    <label>
                      <span>Date completed</span>
                      <Input
                        type="date"
                        value={personal?.completedDate ?? ""}
                        onChange={(event) => updatePersonalDraft({ completedDate: event.target.value })}
                      />
                    </label>
                    <label className="detail-notes-field">
                      <span>Notes & memories</span>
                      <Textarea
                        value={personal?.notes ?? ""}
                        onChange={(event) => updatePersonalDraft({ notes: event.target.value })}
                        maxLength={4000}
                        rows={4}
                        placeholder="Favorite moments, thoughts, or who you played with..."
                      />
                    </label>
                  </div>
                  <div className="detail-editor-footer">
                    <Button
                      type="button"
                      variant="outline"
                      className={`favorite-edit ${personal?.favorite ? "favorite-edit-active" : ""}`}
                      aria-pressed={personal?.favorite ?? false}
                      onClick={() => updatePersonalDraft({ favorite: !personal?.favorite })}
                    >
                      <Heart size={14} fill={personal?.favorite ? "currentColor" : "none"} />
                      {personal?.favorite ? "In favorites" : "Add to favorites"}
                    </Button>
                    <Button
                      type="button"
                      className="button-primary"
                      onClick={() => void savePersonalDetails()}
                      disabled={savingPersonal}
                    >
                      {savingPersonal ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />}
                      Save details
                    </Button>
                  </div>
                  {personalErrorMessage && <p className="card-error" role="alert">{personalErrorMessage}</p>}
                </section>

                {isGame && <PurchaseManager key={item.id} item={item} onUpdate={onUpdate} />}

                <Separator />

                <section className="detail-section">
                  <h3><BookOpen size={14} /> About this {isAnime ? "anime" : isGame ? "game" : isMovie ? "movie" : "series"}</h3>
                  <div className="detail-description">
                    {details?.description ?? (item.source === "manual"
                      ? "This is a manual entry. Add a catalog title to see its description, credits, genres, and other details here."
                      : "No description is available from the catalog for this title.")}
                  </div>
                </section>

                {isAnime && details && (
                  <section className="detail-section streaming-section">
                    <h3><Play size={14} /> Where to watch</h3>
                    {details.streamingPlatforms.length > 0 ? (
                      <>
                        <div className="streaming-platform-list">
                          {details.streamingPlatforms.map((platform) =>
                            platform.url ? (
                              <a
                                className="streaming-platform"
                                href={platform.url}
                                key={platform.name}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {platform.name}
                                <ExternalLink size={11} />
                              </a>
                            ) : (
                              <span className="streaming-platform" key={platform.name}>
                                {platform.name}
                              </span>
                            ),
                          )}
                        </div>
                        <p className="streaming-note">
                          Streaming links are listed by AniList; availability can vary by region.
                        </p>
                      </>
                    ) : (
                      <p className="streaming-note">
                        AniList has no streaming services listed for this title.
                      </p>
                    )}
                  </section>
                )}

                {isGame && item.source === "steam" && (
                  <section className="detail-section steam-reviews">
                    <div className="review-section-heading">
                      <h3><MessageSquare size={14} /> Steam community reviews</h3>
                      <a
                        href={`https://store.steampowered.com/app/${encodeURIComponent(item.sourceId ?? "")}/#app_reviews_hash`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Read all reviews <ExternalLink size={12} />
                      </a>
                    </div>

                    {reviewsLoading ? (
                      <div className="review-loading" aria-label="Loading Steam reviews">
                        <Skeleton className="review-summary-skeleton" />
                        <Skeleton className="review-item-skeleton" />
                        <Skeleton className="review-item-skeleton" />
                      </div>
                    ) : reviewError ? (
                      <div className="details-error" role="status">
                        <AlertCircle size={16} />
                        <span>{reviewError}</span>
                      </div>
                    ) : gameReviews ? (
                      <>
                        <div className="review-summary">
                          <div>
                            <strong>{gameReviews.scoreDescription ?? "Community feedback"}</strong>
                            <span>{gameReviews.totalReviews.toLocaleString()} total Steam reviews</span>
                          </div>
                          <div className="review-summary-counts">
                            <span className="review-positive"><ThumbsUp size={12} />{gameReviews.positiveReviews.toLocaleString()}</span>
                            <span className="review-negative"><ThumbsDown size={12} />{gameReviews.negativeReviews.toLocaleString()}</span>
                          </div>
                          <div className="review-sentiment-track" aria-label={`${gameReviews.totalReviews ? Math.round((gameReviews.positiveReviews / gameReviews.totalReviews) * 100) : 0}% positive`}>
                            <span style={{
                              width: `${gameReviews.totalReviews
                                ? (gameReviews.positiveReviews / gameReviews.totalReviews) * 100
                                : 0}%`,
                            }} />
                          </div>
                        </div>
                        {gameReviews.reviews.length > 0 ? (
                          <div className="review-list">
                            {gameReviews.reviews.map((review) => (
                              <article className="steam-review-card" key={review.reviewId}>
                                <div className="steam-review-heading">
                                  <span className={review.recommended ? "review-positive" : "review-negative"}>
                                    {review.recommended ? <ThumbsUp size={13} /> : <ThumbsDown size={13} />}
                                    {review.recommended ? "Recommended" : "Not recommended"}
                                  </span>
                                  <span>{new Date(review.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
                                </div>
                                <p>{review.review || "This reviewer left no written comment."}</p>
                                <div className="steam-review-meta">
                                  <span>{formatHours(review.playtimeHours)} played</span>
                                  <span>{review.helpfulVotes.toLocaleString()} found helpful</span>
                                  {review.earlyAccess && <span>Early Access</span>}
                                  {review.receivedForFree && <span>Received for free</span>}
                                </div>
                              </article>
                            ))}
                          </div>
                        ) : (
                          <p className="review-empty">No recent English reviews were returned. Read more on Steam.</p>
                        )}
                      </>
                    ) : null}
                  </section>
                )}

                {details && (details.genres.length > 0 || details.tags.length > 0) && (
                  <section className="detail-section">
                    <h3><Tag size={14} /> Genres & tags</h3>
                    <div className="detail-chip-list">
                      {[...details.genres, ...details.tags].map((tag, index) => (
                        <Badge variant="outline" key={`${tag}-${index}`}>{tag}</Badge>
                      ))}
                    </div>
                  </section>
                )}

                {details && (
                  <section className="detail-section">
                    <h3>{isAnime ? <Clapperboard size={14} /> : isGame ? <Building2 size={14} /> : <Tag size={14} />}{isAnime ? "Production details" : isGame ? "Game details" : "Title details"}</h3>
                    <div className="detail-meta-grid">
                      {isAnime ? (
                        <>
                          <DetailMeta label="Format" value={formatCatalogValue(details.format)} />
                          <DetailMeta label="Release" value={[formatCatalogValue(details.season), details.year].filter(Boolean).join(" ") || "Unknown"} />
                          <DetailMeta label="Catalog status" value={formatCatalogValue(details.status)} />
                          <DetailMeta label="Studios" value={details.studios.join(", ") || "Unknown"} />
                        </>
                      ) : isGame ? (
                        <>
                          <DetailMeta label="Developers" value={details.developers.join(", ") || "Unknown"} />
                          <DetailMeta label="Publishers" value={details.publishers.join(", ") || "Unknown"} />
                          <DetailMeta label="Release year" value={details.year?.toString() ?? "Unknown"} />
                          <DetailMeta label="Platforms" value={details.platforms.join(", ") || "Unknown"} />
                          <DetailMeta label="Genres" value={details.genres.join(", ") || "Unknown"} />
                        </>
                      ) : (
                        <>
                          <DetailMeta label="Type" value={isMovie ? "Movie" : "Web series"} />
                          <DetailMeta label="Genres" value={item.genres.join(", ") || "Not set"} />
                          <DetailMeta label="Progress" value={item.totalUnits === null ? `${item.progress} recorded` : `${item.progress} / ${item.totalUnits}`} />
                          <DetailMeta label="Personal entry" value="Saved in your logbook" />
                        </>
                      )}
                    </div>
                  </section>
                )}

                {details && details.screenshots.length > 0 && (
                  <section className="detail-section">
                    <h3><Play size={14} /> Screenshots</h3>
                    <div className="detail-screenshots">
                      {details.screenshots.map((screenshot, index) => (
                        <div className="detail-screenshot" key={screenshot}>
                          <Image
                            src={screenshot}
                            alt={`${displayTitle} screenshot ${index + 1}`}
                            fill
                            sizes="(max-width: 640px) 40vw, 260px"
                            unoptimized
                          />
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {details && (
                  <div className="detail-actions">
                    <Button
                      variant="outline"
                      className="button-outline"
                      nativeButton={false}
                      render={<a href={details.sourceUrl} target="_blank" rel="noreferrer" />}
                    >
                      View catalog page <ExternalLink size={14} />
                    </Button>
                    {details.trailerUrl && (
                      <Button
                        variant="outline"
                        className="button-outline"
                        nativeButton={false}
                        render={<a href={details.trailerUrl} target="_blank" rel="noreferrer" />}
                      >
                        Watch trailer <Play size={14} />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DetailStat({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="detail-stat">
      <span className="detail-stat-label"><Icon size={12} />{label}</span>
      <strong title={value}>{value}</strong>
    </div>
  );
}

function DetailMeta({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-meta-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatCatalogValue(value: string | null): string {
  if (!value) return "Unknown";
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function isMediaStatus(value: string | null): value is MediaStatus {
  return value !== null && mediaStatusSchema.safeParse(value).success;
}

function getSteamPortraitCover(
  source: MediaItem["source"],
  sourceId: string | null,
): string | null {
  if (source !== "steam" || !sourceId || !/^\d+$/.test(sourceId)) return null;
  return `https://cdn.akamai.steamstatic.com/steam/apps/${sourceId}/library_600x900.jpg`;
}

function AddDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (entry: MediaCreateInput) => Promise<void>;
}) {
  const [type, setType] = useState<MediaType>("anime");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [manualTitle, setManualTitle] = useState("");
  const [manualTotal, setManualTotal] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;

    const frameId = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frameId);
  }, [open]);

  async function searchCatalog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 2) {
      setSearchError("Enter at least 2 characters to search.");
      return;
    }

    setSearching(true);
    setSearchError(null);

    try {
      const parameters = new URLSearchParams({ type, q: normalizedQuery });
      const response = await fetch(`/api/search?${parameters.toString()}`);
      if (!response.ok) {
        throw new Error(await getApiError(response));
      }
      const body = catalogResultsResponseSchema.parse(await response.json());
      setResults(body.results);
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Could not search the catalog.");
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function addCatalogItem(result: CatalogResult) {
    setSavingId(result.sourceId);
    setSearchError(null);
    try {
      await onAdd({
        title: result.title,
        type: result.type,
        source: result.source,
        sourceId: result.sourceId,
        coverImage: result.coverImage,
        status: "planned",
        progress: 0,
        totalUnits: result.totalUnits,
        score: null,
        genres: result.genres,
      });
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Could not add this title.");
    } finally {
      setSavingId(null);
    }
  }

  async function addManualItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedTotal = manualTotal ? Number(manualTotal) : null;
    if (!manualTitle.trim()) {
      setManualError("Give your entry a title first.");
      return;
    }
    if (parsedTotal !== null && (!Number.isInteger(parsedTotal) || parsedTotal < 1)) {
      setManualError("The total must be a positive whole number.");
      return;
    }

    setSavingId("manual");
    setManualError(null);
    try {
      await onAdd({
        title: manualTitle.trim(),
        type,
        source: "manual",
        sourceId: null,
        coverImage: null,
        status: type === "anime" || type === "series" ? "watching" : type === "movie" ? "completed" : "playing",
        progress: 0,
        totalUnits: parsedTotal,
        score: null,
        genres: [],
      });
    } catch (error) {
      setManualError(error instanceof Error ? error.message : "Could not add this title.");
    } finally {
      setSavingId(null);
    }
  }

  const catalogName =
    type === "anime"
      ? "AniList"
      : type === "game"
        ? "Steam"
        : type === "movie"
          ? "TMDB"
          : "TVmaze";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="dialog-content add-dialog">
        <DialogHeader className="dialog-heading">
            <div className="eyebrow"><span className="eyebrow-line" /> MAKE IT YOURS</div>
            <DialogTitle className="dialog-title">Add to your logbook<span className="heading-period">.</span></DialogTitle>
            <DialogDescription className="dialog-description">Search the catalog or add a title of your own.</DialogDescription>
        </DialogHeader>

        <Tabs
          value={type}
          onValueChange={(value) => {
            if (value !== "anime" && value !== "game" && value !== "movie" && value !== "series") return;
            setType(value);
            setResults([]);
            setSearchError(null);
          }}
        >
          <TabsList className="add-type-tabs" aria-label="Choose a collection">
            <TabsTrigger value="anime"><Clapperboard size={15} /> Anime</TabsTrigger>
            <TabsTrigger value="game"><Gamepad2 size={15} /> Games</TabsTrigger>
            <TabsTrigger value="movie"><Clapperboard size={15} /> Movies</TabsTrigger>
            <TabsTrigger value="series"><TvMinimalPlay size={15} /> Web series</TabsTrigger>
          </TabsList>
        </Tabs>

        <form className="catalog-search-form" onSubmit={(event) => void searchCatalog(event)}>
          <div className="dialog-search">
            <Search size={18} />
            <Input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                type === "anime"
                  ? "Search anime titles..."
                  : type === "game"
                    ? "Search games on Steam..."
                    : type === "movie"
                      ? "Search movies..."
                      : "Search web series..."
              }
              aria-label={`Search ${type === "anime" ? "anime" : type === "game" ? "games" : type === "movie" ? "movies" : "web series"}`}
            />
          </div>
          <Button className="button-primary" type="submit" disabled={searching}>
            {searching ? <LoaderCircle size={16} className="spin" /> : <Search size={16} />}
            Search
          </Button>
        </form>

        <div className="catalog-attribution">
          <span>SEARCHING {catalogName.toUpperCase()}</span>
          <span>
            {type === "anime"
              ? "Anime powered by AniList"
              : type === "game"
                ? "Games powered by Steam Store"
                : type === "movie"
                  ? "Movies powered by TMDB"
                  : "Web series powered by TVmaze"}
          </span>
        </div>

        {searchError && <div className="dialog-error" role="alert"><AlertCircle size={16} />{searchError}</div>}

        {results.length > 0 && (
          <div className="catalog-results" aria-live="polite">
            {results.map((result) => (
              <article className="catalog-result" key={`${result.source}:${result.sourceId}`}>
                <div className="result-cover">
                  {result.coverImage ? <Image src={result.coverImage} alt="" fill sizes="48px" unoptimized /> : <TvMinimalPlay size={19} />}
                </div>
                <div className="result-copy">
                  <strong>{result.title}</strong>
                  <span>{result.detail}{result.totalUnits ? ` · ${result.totalUnits} ${type === "anime" || type === "series" ? "episodes" : "units"}` : ""}</span>
                </div>
                <Button
                  className="result-add"
                  size="sm"
                  onClick={() => void addCatalogItem(result)}
                  disabled={savingId === result.sourceId}
                  aria-label={`Add ${result.title}`}
                >
                  {savingId === result.sourceId ? <LoaderCircle size={16} className="spin" /> : <Plus size={17} />}
                  <span>Add</span>
                </Button>
              </article>
            ))}
          </div>
        )}

        {!searching && query.trim().length >= 2 && results.length === 0 && !searchError && (
          <div className="no-results"><SearchX size={18} /> No results found. Add it manually below.</div>
        )}

        <div className="manual-divider"><span /> <span>OR ADD YOUR OWN</span> <span /></div>
        <form className="manual-form" onSubmit={(event) => void addManualItem(event)}>
          <label>
            <span>Title</span>
            <Input
              value={manualTitle}
              onChange={(event) => setManualTitle(event.target.value)}
              placeholder={
                type === "anime"
                  ? "e.g. Spirited Away"
                  : type === "game"
                    ? "e.g. A game from your backlog"
                    : type === "movie"
                      ? "e.g. Interstellar"
                      : "e.g. A web series"
              }
              maxLength={160}
            />
          </label>
          <label className="manual-total-field">
            <span>{type === "anime" || type === "series" ? "Episodes" : "Units"} <em>optional</em></span>
            <Input type="number" value={manualTotal} onChange={(event) => setManualTotal(event.target.value)} min="1" step="1" placeholder="—" />
          </label>
          <Button className="button-dark manual-submit" type="submit" disabled={savingId === "manual"}>
            {savingId === "manual" ? <LoaderCircle size={15} className="spin" /> : <Plus size={16} />}
            Add entry
          </Button>
        </form>
        {manualError && <div className="dialog-error" role="alert"><AlertCircle size={16} />{manualError}</div>}
        <div className="dialog-footer"><span>✳</span> Your entries are saved locally in your MongoDB database.</div>
      </DialogContent>
    </Dialog>
  );
}
