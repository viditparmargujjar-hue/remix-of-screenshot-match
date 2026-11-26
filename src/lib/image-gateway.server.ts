export type ImageGatewayConfig = {
  baseURL: string;
  apiKey: string;
  model: string;
  format: "openai";
};

export async function editImage(
  config: ImageGatewayConfig,
  form: FormData,
  signal?: AbortSignal,
  initialRunId?: string,
) {
  form.set("model", config.model);
  form.set("stream", "true");
  form.set("partial_images", "1");
  return fetch(`${config.baseURL}/v1/images/edits`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "X-Lovable-AIG-SDK": "fetch",
      ...(initialRunId ? { "X-Lovable-AIG-Run-ID": initialRunId } : {}),
    },
    body: form,
    signal: signal ?? null,
  });
}