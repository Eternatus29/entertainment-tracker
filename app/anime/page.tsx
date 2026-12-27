import type { Metadata } from "next";
import Tracker from "@/app/tracker";

export const metadata: Metadata = {
  title: "Anime | Afterglow",
};

export default function AnimePage() {
  return <Tracker key="anime" page="anime" />;
}
