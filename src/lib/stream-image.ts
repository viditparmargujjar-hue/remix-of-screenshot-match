import { createParser } from "eventsource-parser";
import { flushSync } from "react-dom";

type ImagePayload = { type?: string; b64_json?: string; error?: { message?: string } };

export async function streamEditedImage(
  form: FormData,
  onFrame: (dataUrl: string, isFinal: boolean) => void,
  runId?: string,
) {
  let currentRunId = runId;
  const send = (stream: boolean) => {
    const body = new FormData();
    form.forEach((value, name) => body.append(name, value));
    body.set("stream", String(stream));
    if (!stream) body.delete("partial_images");
    const headers = new Headers();
    if (currentRunId) headers.set("X-Lovable-AIG-Run-ID", currentRunId);
    return fetch("/api/edit-watermark", { method: "POST", body, headers });
  };

  const response = await send(true);
  if (!response.ok || !response.body) {
    let message = "Image editing failed. Please try again.";
    try {
      const error = (await response.json()) as { error?: string; message?: string };
      message = error.error || error.message || message;
    } catch {
      message = (await response.text().catch(() => "")) || message;
    }
    throw new Error(message);
  }

  let sawEvent = false;
  let completed = false;
  let failure: string | undefined;
  currentRunId = response.headers.get("X-Lovable-AIG-Run-ID") || currentRunId;
  const parser = createParser({
    onEvent(event) {
      let payload: ImagePayload | undefined;
      try {
        payload = JSON.parse(event.data) as ImagePayload;
      } catch {
        return;
      }
      if (event.event === "error" || payload.type === "error") {
        sawEvent = true;
        failure = payload.error?.message || "Image editing failed. Please try again.";
        return;
      }
      const type = event.event || payload.type;
      if (!type?.startsWith("image_edit.") && !type?.startsWith("image_generation.")) return;
      sawEvent = true;
      if (!payload.b64_json) {
        failure = "The image editor returned an empty result.";
        return;
      }
      const isFinal = type.endsWith(".completed");
      flushSync(() => onFrame(`data:image/png;base64,${payload.b64_json}`, isFinal));
      if (isFinal) completed = true;
    },
  });

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      parser.feed(chunk.value);
    }
  } catch (error) {
    if (sawEvent || (error instanceof Error && error.name === "AbortError")) throw error;
  } finally {
    await reader.cancel().catch(() => {});
  }

  if (failure) throw new Error(failure);
  if (!sawEvent) {
    const replay = await send(false);
    if (!replay.ok) throw new Error(`Image editing failed (${replay.status}). Please try again.`);
    const json = (await replay.json()) as { data?: { b64_json?: string }[] };
    const base64 = json.data?.[0]?.b64_json;
    if (!base64) throw new Error("The image editor returned no finished image.");
    onFrame(`data:image/png;base64,${base64}`, true);
    return;
  }
  if (!completed) throw new Error("Image editing ended before a finished image was returned.");
}