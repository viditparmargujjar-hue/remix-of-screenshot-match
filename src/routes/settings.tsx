import { createFileRoute } from "@tanstack/react-router";

import { InfoPage } from "@/components/info-page";
import { SettingsView } from "@/lib/settings-view";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — AI Watermark Remover" },
      { name: "description", content: "Set image quality, brush size and automatic retention for your private local edit history." },
      { property: "og:title", content: "Settings — AI Watermark Remover" },
      { property: "og:description", content: "Set image quality, brush size and automatic retention for your private local edit history." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  return (
    <InfoPage eyebrow="SETTINGS" title="A studio that fits your workflow." intro="Set image quality and choose how long finished edits remain in this browser.">
      <SettingsView />
    </InfoPage>
  );
}