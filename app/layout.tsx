import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { AmbientUniverse } from "@/components/ambient-universe";
import { CustomCursor } from "@/components/custom-cursor";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "Afterglow — your personal entertainment library",
  description:
    "Keep every game, anime, movie, and web series together in one cozy, personal library.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn("dark font-sans", geist.variable)}
      data-scroll-behavior="smooth"
    >
      <body>
        <AmbientUniverse />
        <CustomCursor />
        {children}
      </body>
    </html>
  );
}
