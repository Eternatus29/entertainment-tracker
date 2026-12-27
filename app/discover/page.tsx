import type { Metadata } from "next";
import { Suspense } from "react";
import ProtectedTracker from "@/app/protected-tracker";

export const metadata: Metadata = {
  title: "Discover | Afterglow",
};

export default function DiscoverPage() {
  return (
    <Suspense fallback={<div className="auth-loading">Loading discovery...</div>}>
      <ProtectedTracker page="discover" />
    </Suspense>
  );
}
