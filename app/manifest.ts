import type { MetadataRoute } from "next";
// Lets students "Add to Home screen" / install Rewind like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Rewind — Previous Year Question Papers",
    short_name: "Rewind",
    description: "Free previous year question papers for universities, boards and entrance exams.",
    start_url: "/?source=app",
    scope: "/",
    display: "standalone",
    background_color: "#F4F7FD",
    theme_color: "#F6F4EE", // the installed app paints Android's bottom bar with this: the page colour, so it melts into the fade under the tab bar
    orientation: "portrait",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Saved papers", url: "/saved", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Upload a paper", url: "/upload", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
