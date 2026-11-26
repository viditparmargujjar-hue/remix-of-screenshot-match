import { describe, expect, it } from "vitest";

import {
  MAX_IMAGE_BYTES,
  hasImageSignature,
  readPngDimensions,
  validateImageUpload,
} from "@/lib/watermark-validation";

describe("watermark image validation", () => {
  it("accepts JPG, PNG and WEBP uploads", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(validateImageUpload({ type, size: 100 }).ok).toBe(true);
    }
  });

  it("rejects formats outside JPG, PNG and WEBP", () => {
    expect(validateImageUpload({ type: "image/gif", size: 100 }).ok).toBe(false);
    expect(validateImageUpload({ type: "image/svg+xml", size: 100 }).ok).toBe(false);
  });

  it("allows an image exactly 20 MB and rejects one byte over", () => {
    expect(validateImageUpload({ type: "image/png", size: MAX_IMAGE_BYTES }).ok).toBe(true);
    expect(validateImageUpload({ type: "image/png", size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
  });

  it("rejects empty image files", () => {
    expect(validateImageUpload({ type: "image/png", size: 0 }).ok).toBe(false);
  });

  it("matches the declared image format to its file signature", () => {
    expect(hasImageSignature(new Uint8Array([255, 216, 255, 0]), "image/jpeg")).toBe(true);
    expect(hasImageSignature(new Uint8Array([255, 216, 255, 0]), "image/png")).toBe(false);
  });

  it("accepts up to 40 megapixels and rejects larger PNGs", () => {
    const makePngHeader = (width: number, height: number) => {
      const bytes = new Uint8Array(24);
      bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
      const view = new DataView(bytes.buffer);
      view.setUint32(16, width);
      view.setUint32(20, height);
      return bytes;
    };
    expect(readPngDimensions(makePngHeader(8000, 5000))).toEqual({ width: 8000, height: 5000 });
    expect(readPngDimensions(makePngHeader(8001, 5000))).toBeNull();
  });
});