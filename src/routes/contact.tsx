import { createFileRoute, Link } from "@tanstack/react-router";

import { InfoPage, InfoSection } from "@/components/info-page";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — AI Watermark Remover" },
      { name: "description", content: "Contact information for AI Watermark Remover, an image editing studio for authorized personal image edits." },
      { property: "og:title", content: "Contact — AI Watermark Remover" },
      { property: "og:description", content: "Contact information for AI Watermark Remover, an image editing studio for authorized personal image edits." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <InfoPage eyebrow="CONTACT" title="We’re here to help." intro="Support details are not configured yet, so we won’t send you to an unmonitored inbox.">
      <InfoSection title="Support contact">
        <p>There isn’t a support email address for this studio at this time. Please check the frequently asked questions for information about image selection, processing and local file storage.</p>
        <Button asChild type="button" variant="outline" className="h-10 rounded-xl border-studio-line text-xs font-semibold">
          <Link to="/"><span>Return to the workspace and browse FAQs</span></Link>
        </Button>
      </InfoSection>
      <InfoSection title="Before you edit">
        <p>Only use images you own or have permission to modify. The studio is not intended for bypassing licensing or creator ownership marks.</p>
      </InfoSection>
    </InfoPage>
  );
}