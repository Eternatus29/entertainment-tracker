import type { Metadata } from "next";
import { Suspense } from "react";
import ProtectedTracker from "@/app/protected-tracker";

export const metadata: Metadata = {
  title: "Anime | Afterglow",
};

export default function AnimePage() {
  return (
    <Suspense fallback={<div className="auth-loading">Loading your library...</div>}>
      <ProtectedTracker page="anime" />
    </Suspense>
  );
}
