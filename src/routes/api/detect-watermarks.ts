import { createOpenAI } from "@ai-sdk/openai";
import { Output, streamText } from "ai";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { createLovableAiGatewayRunIdFetch, getLovableAiGatewayRunId } from "@/lib/ai-gateway-run-id.server";
import { hasImageSignature, MAX_IMAGE_BYTES, readPngDimensions, SUPPORTED_IMAGE_TYPES } from "@/lib/watermark-validation";

const regionSchema = z.object({
  regions: z.array(
    z.object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
      width: z.number().min(0).max(1),
      height: z.number().min(0).max(1),
      description: z.string().max(100),
      confidence: z.number().min(0).max(1),
    }),
  ).max(12),
});

function errorResponse(error: unknown) {
  const candidate = error as { statusCode?: number; message?: string };
  const status = candidate.statusCode && candidate.statusCode >= 400 && candidate.statusCode <= 599
    ? candidate.statusCode
    : 502;
  return Response.json(
    { error: candidate.message || "Image analysis failed. Please try again." },
    { status },
  );
}

export const Route = createFileRoute("/api/detect-watermarks")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let file: FormDataEntryValue | null;
        try {
          file = (await request.formData()).get("image");
        } catch {
          return Response.json({ error: "The image upload could not be read." }, { status: 400 });
        }
        if (!(file instanceof File)) return Response.json({ error: "Choose an image to inspect." }, { status: 400 });
        if (!(SUPPORTED_IMAGE_TYPES as readonly string[]).includes(file.type) || file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
          return Response.json({ error: "Choose a JPG, PNG or WEBP image up to 20 MB." }, { status: 400 });
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!hasImageSignature(bytes, file.type)) {
          return Response.json({ error: "The image type does not match the uploaded file." }, { status: 400 });
        }
        if (file.type === "image/png" && !readPngDimensions(bytes)) {
          return Response.json({ error: "Choose an image up to 12,000 pixels on each side and 40 megapixels total." }, { status: 400 });
        }
        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) return Response.json({ error: "Image analysis is not configured yet." }, { status: 500 });

        const runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
        const openai = createOpenAI({
          baseURL: "https://ai.gateway.lovable.dev/v1",
          apiKey,
          headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
          fetch: runIdFetch.fetch,
        });
        const encoded = Buffer.from(bytes).toString("base64");
        const dataUrl = `data:${file.type};base64,${encoded}`;

        try {
          const result = streamText({
            model: openai.responses("openai/gpt-6.1-sol"),
            instructions:
              "Review this image for visible overlaid watermarks only: repeated ownership/attribution text, semi-transparent text, or a distinct logo over the photo. Return up to 12 normalized bounding rectangles for likely overlay marks. Coordinates use 0 to 1 relative to full image width and height. Do not label natural text, signage, clothing, objects, or unrelated image content. If uncertain, return fewer regions. Describe each briefly and set confidence from 0 to 1.",
            messages: [{ role: "user", content: [{ type: "text", text: "Inspect the uploaded image and report only likely watermark overlays." }, { type: "image", image: new URL(dataUrl) }] }],
            output: Output.object({ schema: regionSchema }),
            providerOptions: {
              openai: {
                forceReasoning: true,
                reasoningEffort: "low",
                reasoningSummary: "auto",
                store: false,
                include: ["reasoning.encrypted_content"],
              },
            },
            maxRetries: 0,
          });
          const output = await result.output;
          const headers = new Headers();
          const runId = runIdFetch.getRunId();
          if (runId) headers.set("X-Lovable-AIG-Run-ID", runId);
          return Response.json(output, { headers });
        } catch (error) {
          return errorResponse(error);
        }
      },
    },
  },
});