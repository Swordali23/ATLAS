import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Atlas", short_name: "Atlas", description: "Budget et investissements, sur votre ordinateur", lang: "fr", start_url: "/", display: "standalone",
    background_color: "#f2f5f4", theme_color: "#0d5c60", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
