import { isProviderApiKeyConfigured } from "openclaw/plugin-sdk/provider-auth";
import { resolveApiKeyForProvider } from "openclaw/plugin-sdk/provider-auth-runtime";
import { resolveProviderHttpRequestConfig } from "openclaw/plugin-sdk/provider-http";
import type {
  ImageGenerationProvider,
  ImageGenerationResult,
} from "openclaw/plugin-sdk/image-generation";

const DEFAULT_QWEN_IMAGE_BASE_URL = "https://dashscope-intl.aliyuncs.com";
const DEFAULT_QWEN_IMAGE_MODEL = "qwen-image-layered"; // As requested for KISS approach
const DEFAULT_TIMEOUT_MS = 120000;

export function buildQwenImageGenerationProvider(): ImageGenerationProvider {
  return {
    id: "qwen",
    label: "Qwen Cloud",
    defaultModel: DEFAULT_QWEN_IMAGE_MODEL,
    models: ["qwen-image-layered"],
    isConfigured: ({ agentDir }) =>
      isProviderApiKeyConfigured({ provider: "qwen", agentDir }),
    async generateImage(req): Promise<ImageGenerationResult> {
      const fetchFn = fetch;
      const auth = await resolveApiKeyForProvider({
        provider: "qwen",
        cfg: req.cfg,
        agentDir: req.agentDir,
        store: req.authStore,
      });

      if (!auth.apiKey) throw new Error("Qwen API key missing");

      const { baseUrl, headers } = resolveProviderHttpRequestConfig({
        baseUrl: req.cfg?.models?.providers?.qwen?.baseUrl?.trim() || DEFAULT_QWEN_IMAGE_BASE_URL,
        defaultBaseUrl: DEFAULT_QWEN_IMAGE_BASE_URL,
        defaultHeaders: {
          Authorization: `Bearer ${auth.apiKey}`,
          "Content-Type": "application/json",
          "X-DashScope-Async": "enable",
        },
        provider: "qwen",
        capability: "image",
        transport: "http",
      });

      const model = req.model?.trim() || DEFAULT_QWEN_IMAGE_MODEL;
      const taskUrl = `${baseUrl.replace(/\/+$/u, "")}/api/v1/services/aigc/text2image/image-synthesis`;

      const startRes = await fetchFn(taskUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          input: { prompt: req.prompt },
        }),
      });

      if (!startRes.ok) {
        throw new Error(`DashScope API error: ${startRes.status} ${await startRes.text()}`);
      }

      const startData = await startRes.json();
      const taskId = startData.output?.task_id;
      if (!taskId) throw new Error("Missing task_id in DashScope response");

      // Simple polling loop
      const startTime = Date.now();
      const timeoutMs = req.timeoutMs || DEFAULT_TIMEOUT_MS;

      while (Date.now() - startTime < timeoutMs) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const statusUrl = `${baseUrl.replace(/\/+$/u, "")}/api/v1/tasks/${taskId}`;
        
        const statusRes = await fetchFn(statusUrl, {
          headers: { Authorization: `Bearer ${auth.apiKey}` },
        });

        if (!statusRes.ok) continue;

        const statusData = await statusRes.json();
        const state = statusData.output?.task_status;

        if (state === "SUCCEEDED") {
          const results = statusData.output?.results || [];
          return {
            providerOutput: statusData,
            images: results.map((r: any) => ({
              url: r.url,
            })),
          };
        }

        if (state === "FAILED" || state === "CANCELED") {
          throw new Error(`DashScope task failed: ${statusData.output?.code} ${statusData.output?.message}`);
        }
      }

      throw new Error(`Qwen image generation timed out after ${timeoutMs}ms`);
    },
  };
}
