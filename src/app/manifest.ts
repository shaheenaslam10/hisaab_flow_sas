import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HisaabFlow — Business & Home Finance OS",
    short_name: "HisaabFlow",
    description:
      "Multi-workspace double-entry ledger, custodian wallets, unit costing, worker settlements, and family expense nudges.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F4",
    theme_color: "#FAF8F4",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
