import type { Metadata } from "next";
import { Suspense } from "react";
import ProtectedTracker from "@/app/protected-tracker";

export const metadata: Metadata = {
  title: "Web series | Afterglow",
};

export default function SeriesPage() {
  return (
    <Suspense fallback={<div className="auth-loading">Loading your library...</div>}>
      <ProtectedTracker page="series" />
    </Suspense>
  );
}
