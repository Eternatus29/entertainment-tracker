import type { Metadata } from "next";
import { Suspense } from "react";
import ProtectedTracker from "@/app/protected-tracker";

export const metadata: Metadata = {
  title: "Your profile | Afterglow",
};

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="auth-loading">Loading your profile...</div>}>
      <ProtectedTracker page="profile" />
    </Suspense>
  );
}
