import { env } from "../env.js";

export interface AiHealthStatus {
  connected: boolean;
  provider: string;
  model: string;
  availableModels: string[];
  reason: string | null;
}

export interface AiGenerationResult {
  content: string;
  provider: string;
  model: string;
}

export interface AIProvider {
  readonly providerName: string;
  readonly modelName: string;
  checkHealth(): Promise<AiHealthStatus>;
  generate(params: {
    systemPrompt: string;
    userPrompt: string;
  }): Promise<AiGenerationResult>;
}

/**
 * Strip <think>...</think> reasoning blocks if emitted by Qwen3 models.
 */
export function stripThinkingTags(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export class OllamaProvider implements AIProvider {
  readonly providerName = "ollama";
  readonly baseUrl: string;
  readonly modelName: string;

  constructor(baseUrl = env.ollamaBaseUrl, modelName = env.ollamaModel) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.modelName = modelName;
  }

  async checkHealth(): Promise<AiHealthStatus> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${this.baseUrl}/api/tags`, {
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        return {
          connected: false,
          provider: this.providerName,
          model: this.modelName,
          availableModels: [],
          reason: `Ollama returned HTTP ${res.status}`,
        };
      }

      const data = (await res.json()) as {
        models?: { name?: string; model?: string }[];
      };
      const models = (data.models ?? [])
        .map((m) => m.name || m.model || "")
        .filter(Boolean);

      const hasModel = models.some(
        (m) => m === this.modelName || m.startsWith(`${this.modelName}:`),
      );

      if (!hasModel) {
        return {
          connected: false,
          provider: this.providerName,
          model: this.modelName,
          availableModels: models,
          reason: `Model ${this.modelName} is not pulled in local Ollama.`,
        };
      }

      return {
        connected: true,
        provider: this.providerName,
        model: this.modelName,
        availableModels: models,
        reason: null,
      };
    } catch (err) {
      return {
        connected: false,
        provider: this.providerName,
        model: this.modelName,
        availableModels: [],
        reason:
          err instanceof Error
            ? `Local Ollama unreachable (${err.message})`
            : "Local Ollama unreachable",
      };
    }
  }

  async generate(params: {
    systemPrompt: string;
    userPrompt: string;
  }): Promise<AiGenerationResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);

    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.modelName,
        stream: false,
        think: false,
        options: { temperature: 0.2 },
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Ollama /api/chat failed with HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      message?: { content?: string };
      model?: string;
    };

    const content = stripThinkingTags(json.message?.content ?? "");
    return {
      content,
      provider: this.providerName,
      model: json.model || this.modelName,
    };
  }
}

export const defaultAiProvider: AIProvider = new OllamaProvider();
