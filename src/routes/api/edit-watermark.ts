import { createFileRoute } from "@tanstack/react-router";

import { editImage } from "@/lib/image-gateway.server";
import { hasImageSignature, MAX_IMAGE_BYTES, readPngDimensions, SUPPORTED_IMAGE_TYPES } from "@/lib/watermark-validation";

export const Route = createFileRoute("/api/edit-watermark")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return Response.json({ error: "The image edit request could not be read." }, { status: 400 });
        }
        const image = form.get("image");
        const mask = form.get("mask");
        const prompt = form.get("prompt");
        const quality = form.get("quality");
        const permissionConfirmed = form.get("permissionConfirmed");
        if (!(image instanceof File) || !(mask instanceof File) || typeof prompt !== "string" || prompt.length > 800) {
          return Response.json({ error: "An image, mask and short edit instruction are required." }, { status: 400 });
        }
        if (permissionConfirmed !== "true") {
          return Response.json({ error: "Confirm that you own this image or have permission before editing it." }, { status: 403 });
        }
        if (
          !(SUPPORTED_IMAGE_TYPES as readonly string[]).includes(image.type) ||
          image.size <= 0 || image.size > MAX_IMAGE_BYTES ||
          mask.type !== "image/png" || mask.size <= 0 || mask.size > MAX_IMAGE_BYTES
        ) {
          return Response.json({ error: "Choose a supported image up to 20 MB and a matching PNG mask." }, { status: 400 });
        }
        if (quality !== "medium" && quality !== "high" && quality !== "max") {
          return Response.json({ error: "Choose a supported image quality setting." }, { status: 400 });
        }
        const [imageBytes, maskBytes] = await Promise.all([image.arrayBuffer(), mask.arrayBuffer()]);
        if (!hasImageSignature(new Uint8Array(imageBytes), image.type) || !hasImageSignature(new Uint8Array(maskBytes), mask.type)) {
          return Response.json({ error: "One of the uploaded files is not a valid image." }, { status: 400 });
        }
        const imageDimensions = image.type === "image/png" ? readPngDimensions(new Uint8Array(imageBytes)) : null;
        const maskDimensions = readPngDimensions(new Uint8Array(maskBytes));
        if (!imageDimensions || !maskDimensions || imageDimensions.width !== maskDimensions.width || imageDimensions.height !== maskDimensions.height) {
          return Response.json({ error: "The mask must be a PNG matching the uploaded image dimensions." }, { status: 400 });
        }

        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) return Response.json({ error: "Image editing is not configured yet." }, { status: 500 });
        const editForm = new FormData();
        editForm.set("image", image, image.name || "original-image");
        editForm.set("mask", mask, "selected-watermark-mask.png");
        editForm.set("prompt", prompt);
        editForm.set("quality", quality);
        const upstream = await editImage({
          baseURL: "https://ai.gateway.lovable.dev",
          apiKey,
          model: "openai/gpt-image-2.5-sunburst",
          format: "openai",
        }, editForm, undefined, request.headers.get("X-Lovable-AIG-Run-ID") ?? undefined);

        const headers = new Headers({
          "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
          "Cache-Control": "no-cache, no-transform",
        });
        const runId = upstream.headers.get("X-Lovable-AIG-Run-ID");
        if (runId) headers.set("X-Lovable-AIG-Run-ID", runId);
        if (!upstream.ok) return new Response(upstream.body, { status: upstream.status, headers });
        return new Response(upstream.body, { status: upstream.status, headers });
      },
    },
  },
});