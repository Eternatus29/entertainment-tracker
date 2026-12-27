import type { PointerEvent } from "react";

export function updatePointerTilt(event: PointerEvent<HTMLElement>) {
  const element = event.currentTarget;
  const bounds = element.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) return;

  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const tilt = reducedMotion || event.pointerType === "touch" ? 0 : 3.2;

  element.style.setProperty("--card-pointer-x", `${x}px`);
  element.style.setProperty("--card-pointer-y", `${y}px`);
  element.style.setProperty(
    "--card-tilt-x",
    `${((y / bounds.height) - 0.5) * -tilt}deg`,
  );
  element.style.setProperty(
    "--card-tilt-y",
    `${((x / bounds.width) - 0.5) * tilt}deg`,
  );
}

export function resetPointerTilt(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.setProperty("--card-pointer-x", "50%");
  event.currentTarget.style.setProperty("--card-pointer-y", "50%");
  event.currentTarget.style.setProperty("--card-tilt-x", "0deg");
  event.currentTarget.style.setProperty("--card-tilt-y", "0deg");
}
