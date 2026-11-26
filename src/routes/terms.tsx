import { createFileRoute } from "@tanstack/react-router";

import { InfoPage, InfoSection } from "@/components/info-page";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms — AI Watermark Remover" },
      { name: "description", content: "Terms for authorized image editing with AI Watermark Remover." },
      { property: "og:title", content: "Terms — AI Watermark Remover" },
      { property: "og:description", content: "Terms for authorized image editing with AI Watermark Remover." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <InfoPage eyebrow="TERMS" title="Use the editor responsibly." intro="By using this image editor, you agree to follow these terms and the image rights that apply to your files.">
      <InfoSection title="Images you may edit">
        <p>You may upload and process only images you own or have permission to modify. You are responsible for ensuring that your use of each image is lawful and authorized.</p>
        <p>This service must not be used to bypass image licensing, creator ownership marks or another person’s rights.</p>
      </InfoSection>
      <InfoSection title="AI-generated edits">
        <p>AI may reconstruct a selected area imperfectly. Review the result before downloading or relying on it. Results can vary and are not guaranteed to be identical to an unmarked original.</p>
        <p>The editor uses the mask you review to request a localized reconstruction. The full original image is supplied to the AI service so it has surrounding context for the edit.</p>
      </InfoSection>
      <InfoSection title="Your files and account">
        <p>You keep responsibility for your uploads and downloads. This studio currently does not require a user account. Local history stays in your browser and is removed according to your selected retention period or when you clear it.</p>
      </InfoSection>
      <InfoSection title="Availability">
        <p>Image analysis and editing require a working AI service and may be unavailable or limited from time to time. Do not upload confidential or highly sensitive images unless you are comfortable with AI processing described in the Privacy page.</p>
      </InfoSection>
      <p className="text-xs text-studio-subtle">Last updated: November 22, 2026</p>
    </InfoPage>
  );
}