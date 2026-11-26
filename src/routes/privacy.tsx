import { createFileRoute } from "@tanstack/react-router";

import { InfoPage, InfoSection } from "@/components/info-page";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy — AI Watermark Remover" },
      { name: "description", content: "How AI Watermark Remover processes image uploads and keeps recent edits in your browser." },
      { property: "og:title", content: "Privacy — AI Watermark Remover" },
      { property: "og:description", content: "How AI Watermark Remover processes image uploads and keeps recent edits in your browser." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <InfoPage eyebrow="PRIVACY" title="Your images stay yours." intro="This studio sends images only when you request AI analysis or an image edit. It does not make uploaded images publicly available.">
      <InfoSection title="Images sent for AI processing">
        <p>When you ask for watermark suggestions, the selected image is sent securely to Lovable AI for visual analysis. When you request a removal, the original image, transparent selection mask and edit instruction are sent securely so the selected area can be reconstructed. The AI service may process image content to provide the requested result.</p>
        <p>The app does not save uploaded or processed images on its own servers. The sample image is included with the app and is not a user upload.</p>
      </InfoSection>
      <InfoSection title="History stored on your device">
        <p>Recent originals and finished images are stored in your browser’s local database on this device. Settings are stored locally in your browser as well. Choose automatic removal after 24 hours, 3 days or 7 days, or clear history sooner in Settings. Clearing browser site data also removes these saved items.</p>
      </InfoSection>
      <InfoSection title="Permission and image rights">
        <p>Only upload images you own or have permission to modify. Confirm this before requesting a removal. Do not use this studio to bypass licensing, creator ownership marks or other people’s rights.</p>
      </InfoSection>
      <InfoSection title="Your choices">
        <p>You can decline AI processing by not scanning or editing an image. You can delete locally saved history at any time from the Settings page.</p>
      </InfoSection>
      <p className="text-xs text-studio-subtle">Last updated: November 22, 2026</p>
    </InfoPage>
  );
}