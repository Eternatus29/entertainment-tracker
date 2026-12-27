import type { Metadata } from "next";
import Tracker from "@/app/tracker";

export const metadata: Metadata = {
  title: "Web series | Afterglow",
};

export default function SeriesPage() {
  return <Tracker key="series" page="series" />;
}
