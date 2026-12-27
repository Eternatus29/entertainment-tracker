import Link from "next/link";
import { ArrowUpRight, UserRound } from "lucide-react";

export function AccountControls({
  email,
  isActive,
}: {
  email: string;
  isActive: boolean;
}) {
  return (
    <Link
      className="sidebar-profile-link"
      href="/profile"
      aria-current={isActive ? "page" : undefined}
      title="Open profile and account settings"
    >
      <span className="sidebar-profile">
        <span className="profile-avatar" aria-hidden="true">
          <UserRound size={15} />
        </span>
        <span className="profile-copy">
          <span className="profile-name">Your profile</span>
          <span className="profile-subtitle" title={email}>{email}</span>
        </span>
      </span>
      <ArrowUpRight size={14} className="sidebar-profile-arrow" aria-hidden="true" />
    </Link>
  );
}
