const axios = require('axios');

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const MODELS_CACHE_TTL_MS = 10 * 60 * 1000;

const DEFAULT_GROQ_MODELS = [
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
];

const NON_CHAT_MODEL_PATTERN =
  /whisper|tts|guard|embed|rerank|moderation|safeguard|orpheus|playai/i;

const PREFERRED_PREFIXES = [
  'openai/gpt-oss-120b',
  'qwen/qwen3.8',
  'meta-llama/llama-4',
  'openai/gpt-oss-20b',
  'qwen/',
  'qwen-',
  'meta-llama/',
  'llama',
  'deepseek',
  'gemma',
];

const modelCache = new Map();

function getGroqApiKey(overrideKey) {
  const key = overrideKey || process.env.GROQ_API_KEY;
  return typeof key === 'string' && key.trim() ? key.trim() : null;
}

function isGroqConfigured() {
  return Boolean(getGroqApiKey());
}

function getModelPriority(modelId) {
  const configured = process.env.GROQ_MODEL?.trim();
  if (configured && modelId === configured) return -1;

  const index = PREFERRED_PREFIXES.findIndex((prefix) =>
    modelId.toLowerCase().startsWith(prefix)
  );
  return index === -1 ? PREFERRED_PREFIXES.length : index;
}

/**
 * Fetch and cache active chat models accessible to the configured Groq API key.
 */
async function getAvailableGroqModels(overrideKey) {
  const apiKey = getGroqApiKey(overrideKey);
  if (!apiKey) return [];

  const cached = modelCache.get(apiKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.models;
  }

  const configuredModel = process.env.GROQ_MODEL?.trim();

  try {
    const response = await axios.get(`${GROQ_BASE_URL}/models`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    });

    const apiModels = Array.isArray(response.data?.data)
      ? response.data.data
          .map((item) => item?.id)
          .filter(
            (id) => typeof id === 'string' && id.trim() && !NON_CHAT_MODEL_PATTERN.test(id)
          )
      : [];

    if (apiModels.length > 0) {
      const sorted = [...new Set(apiModels)].sort(
        (a, b) => getModelPriority(a) - getModelPriority(b)
      );

      modelCache.set(apiKey, {
        models: sorted,
        expiresAt: Date.now() + MODELS_CACHE_TTL_MS,
      });
      return sorted;
    }
  } catch (error) {
    console.warn(
      '[Groq] Failed to list available models:',
      error.response?.data?.error?.message || error.message
    );
  }

  return [configuredModel, ...DEFAULT_GROQ_MODELS].filter(
    (modelName, index, arr) => modelName && arr.indexOf(modelName) === index
  );
}

function stripReasoningTags(text) {
  const stripped = text.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').trim();
  return stripped || text.trim();
}

async function sendGroqChatRequest(apiKey, payload) {
  const response = await axios.post(`${GROQ_BASE_URL}/chat/completions`, payload, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    timeout: 60000,
  });

  const rawText = response.data?.choices?.[0]?.message?.content;
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error(`Groq model ${payload.model} returned an empty response.`);
  }

  return stripReasoningTags(rawText);
}

/**
 * Generate a chat completion using Groq with automatic model discovery and fallback.
 */
async function generateWithGroq(systemPrompt, userPrompt, options = {}) {
  const apiKey = getGroqApiKey(options.apiKey);
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured.');
  }

  const discoveredModels = await getAvailableGroqModels(apiKey);
  const modelsToTry = [
    ...(typeof options.model === 'string' &&
    options.model.trim() &&
    !options.model.startsWith('gemini-') &&
    !options.model.startsWith('gpt-4o')
      ? [options.model.trim()]
      : []),
    ...discoveredModels,
  ].filter((modelName, index, arr) => modelName && arr.indexOf(modelName) === index);

  if (modelsToTry.length === 0) {
    throw new Error('No accessible Groq chat models found.');
  }

  const responseFormat =
    options.response_format ||
    (options.jsonMode ? { type: 'json_object' } : undefined);

  const messages = [
    ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
    { role: 'user', content: userPrompt },
  ];

  let lastError;

  for (const modelName of modelsToTry) {
    const payload = {
      model: modelName,
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.max_tokens ?? 4096,
      ...(responseFormat && { response_format: responseFormat }),
    };

    try {
      const content = await sendGroqChatRequest(apiKey, payload);
      return { content, usedModel: modelName };
    } catch (error) {
      if (payload.response_format && error.response?.status === 400) {
        try {
          const { response_format, ...fallbackPayload } = payload;
          const content = await sendGroqChatRequest(apiKey, fallbackPayload);
          return { content, usedModel: modelName };
        } catch (retryError) {
          error = retryError;
        }
      }

      lastError = error;
      const detail =
        error.response?.data?.error?.message || error.message;
      console.warn(`[Groq] Model "${modelName}" failed:`, detail);
    }
  }

  const finalMessage =
    lastError?.response?.data?.error?.message ||
    lastError?.message ||
    'All Groq models failed.';
  throw new Error(finalMessage);
}

/**
 * Convenience helper returning generated text directly.
 */
async function chatWithGroq(userMessage, systemPrompt = 'You are a helpful AI assistant.', options = {}) {
  const { content } = await generateWithGroq(systemPrompt, userMessage, options);
  return content;
}

module.exports = {
  isGroqConfigured,
  getAvailableGroqModels,
  generateWithGroq,
  chatWithGroq,
};
