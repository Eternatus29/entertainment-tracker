import { Suspense } from "react";
import ProtectedTracker from "@/app/protected-tracker";

export default function Home() {
  return (
    <Suspense fallback={<div className="auth-loading">Loading your library...</div>}>
      <ProtectedTracker page="overview" />
    </Suspense>
  );
}
