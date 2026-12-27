import type { Metadata } from "next";
import Tracker from "@/app/tracker";

export const metadata: Metadata = {
  title: "My library | Afterglow",
};

export default function LibraryPage() {
  return <Tracker key="library" page="library" />;
}
