import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/layout/shell";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Atlas", template: "%s · Atlas" }, description: "Budget et investissements, sur votre ordinateur", referrer: "no-referrer" };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#14201f" }], viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="fr" suppressHydrationWarning><body><Shell>{children}</Shell></body></html>;
}
