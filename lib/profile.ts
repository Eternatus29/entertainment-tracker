export const AVATAR_OPTIONS = [
  { id: "orbit", label: "Orbit", src: "/profile/avatar-orbit.svg" },
  { id: "ember", label: "Ember", src: "/profile/avatar-ember.svg" },
  { id: "bloom", label: "Bloom", src: "/profile/avatar-bloom.svg" },
  { id: "tide", label: "Tide", src: "/profile/avatar-tide.svg" },
] as const;

export const BACKGROUND_OPTIONS = [
  { id: "afterhours", label: "After hours", src: "/profile/cover-afterhours.svg" },
  { id: "stardust", label: "Stardust", src: "/profile/cover-stardust.svg" },
  { id: "wildwood", label: "Wildwood", src: "/profile/cover-wildwood.svg" },
  { id: "sunset", label: "Last light", src: "/profile/cover-sunset.svg" },
] as const;

export type AvatarId = (typeof AVATAR_OPTIONS)[number]["id"];
export type BackgroundId = (typeof BACKGROUND_OPTIONS)[number]["id"];

export type ProfilePreferences = {
  avatarId: AvatarId;
  backgroundId: BackgroundId;
};

export const DEFAULT_PROFILE_PREFERENCES: ProfilePreferences = {
  avatarId: "orbit",
  backgroundId: "afterhours",
};

export function isAvatarId(value: unknown): value is AvatarId {
  return AVATAR_OPTIONS.some((option) => option.id === value);
}

export function isBackgroundId(value: unknown): value is BackgroundId {
  return BACKGROUND_OPTIONS.some((option) => option.id === value);
}
