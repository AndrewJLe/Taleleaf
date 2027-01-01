import type { MetadataRoute } from "next";

/** What a phone or computer needs to open TaleLeaf from an icon, without the browser's bars. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/library",
    name: "TaleLeaf",
    short_name: "TaleLeaf",
    description: "Read your books with a companion that never spoils the story.",
    start_url: "/library",
    scope: "/",
    display: "standalone",
    background_color: "#fbfcfb",
    icons: [
      { src: "/icons/spring-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/spring-512.png", sizes: "512x512", type: "image/png" },
      // With more room around him, as some phones cut icons into a circle.
      { src: "/icons/spring-round-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
