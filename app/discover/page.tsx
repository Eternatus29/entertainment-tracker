import type { Metadata } from "next";
import Tracker from "@/app/tracker";

export const metadata: Metadata = {
  title: "Discover | Afterglow",
};

export default function DiscoverPage() {
  return <Tracker key="discover" page="discover" />;
}
