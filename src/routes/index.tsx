import { createFileRoute } from "@tanstack/react-router";

import { WatermarkWorkspace } from "@/lib/watermark-workspace";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Watermark Remover — Edit Your Own Images" },
      { name: "description", content: "Review and remove watermark areas from images you own using AI inpainting, with editable masks, local history and full-size downloads." },
      { property: "og:title", content: "AI Watermark Remover — Edit Your Own Images" },
      { property: "og:description", content: "Review and remove watermark areas from images you own using AI inpainting, with editable masks, local history and full-size downloads." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WatermarkWorkspace,
});