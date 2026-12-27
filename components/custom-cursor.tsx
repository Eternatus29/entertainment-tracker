"use client";

import { useEffect, useRef } from "react";

export function CustomCursor() {
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cursor = cursorRef.current;
    if (!cursor) return;
    const mount = cursor;

    const finePointer = window.matchMedia("(pointer: fine)");
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    function hideCursor() {
      mount.dataset.visible = "false";
      mount.dataset.pressed = "false";
      document.body.classList.remove("has-custom-cursor");
    }

    function handlePointerMove(event: PointerEvent) {
      if (
        event.pointerType !== "mouse" ||
        !finePointer.matches ||
        reducedMotion.matches
      ) {
        return;
      }

      document.body.classList.add("has-custom-cursor");
      mount.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
      mount.dataset.visible = "true";
      const target = event.target;
      mount.dataset.interactive =
        target instanceof Element &&
        target.closest(
          'a, button, [role="button"], summary, select, [data-cursor="interactive"]',
        )
          ? "true"
          : "false";
    }

    function handlePointerDown(event: PointerEvent) {
      if (event.pointerType === "mouse" && event.button === 0) {
        mount.dataset.pressed = "true";
      }
    }

    function handlePointerUp() {
      mount.dataset.pressed = "false";
    }

    function handleWindowMouseOut(event: MouseEvent) {
      if (event.relatedTarget === null) hideCursor();
    }

    function handleMotionPreferenceChange() {
      if (reducedMotion.matches || !finePointer.matches) hideCursor();
    }

    window.addEventListener("pointermove", handlePointerMove, {
      passive: true,
    });
    window.addEventListener("pointerdown", handlePointerDown, {
      passive: true,
    });
    window.addEventListener("pointerup", handlePointerUp, {
      passive: true,
    });
    window.addEventListener("mouseout", handleWindowMouseOut);
    finePointer.addEventListener("change", handleMotionPreferenceChange);
    reducedMotion.addEventListener("change", handleMotionPreferenceChange);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("mouseout", handleWindowMouseOut);
      finePointer.removeEventListener("change", handleMotionPreferenceChange);
      reducedMotion.removeEventListener(
        "change",
        handleMotionPreferenceChange,
      );
      document.body.classList.remove("has-custom-cursor");
    };
  }, []);

  return (
    <div
      ref={cursorRef}
      className="custom-cursor"
      data-visible="false"
      data-interactive="false"
      data-pressed="false"
      aria-hidden="true"
    >
      <span className="custom-cursor-ring" />
      <span className="custom-cursor-core" />
      <span className="custom-cursor-orbit" />
    </div>
  );
}
