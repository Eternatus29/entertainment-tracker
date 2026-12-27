import type { PurchasePlatform } from "@/lib/media";

export const PURCHASE_PLATFORMS: { value: PurchasePlatform; label: string }[] = [
  { value: "steam", label: "Steam" },
  { value: "epic", label: "Epic Games Store" },
  { value: "playstation", label: "PlayStation Store" },
  { value: "xbox", label: "Xbox" },
  { value: "nintendo", label: "Nintendo eShop" },
  { value: "physical", label: "Physical copy" },
  { value: "other", label: "Other" },
];

export function getPurchasePlatformLabel(platform: PurchasePlatform): string {
  return PURCHASE_PLATFORMS.find((entry) => entry.value === platform)?.label ?? "Other";
}
