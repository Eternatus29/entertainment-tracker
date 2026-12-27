import type { Metadata } from "next";
import Tracker from "@/app/tracker";

export const metadata: Metadata = {
  title: "Movies | Afterglow",
};

export default function MoviesPage() {
  return <Tracker key="movies" page="movies" />;
}
