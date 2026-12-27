import type { Metadata } from "next";
import Tracker from "@/app/tracker";

export const metadata: Metadata = {
  title: "Games | Afterglow",
};

export default function GamesPage() {
  return <Tracker key="games" page="games" />;
}
