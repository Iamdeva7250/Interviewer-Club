
const axios = require('axios');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const keyManager = require('../utils/AIKeyManager');
const { discoverGeminiModels } = require('../utils/gemini');
const { generateWithGroq } = require('../utils/groq');
const AIUsageLog = require('../models/AIUsageLog');

class AIRouter {
    constructor() {
        this.fallbackModel = 'gpt-4o-mini';
        this.geminiModel = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
        this.geminiFallbackModels = [
            'gemini-3.8-flash',
            'gemini-3.5-flash-lite'
        ];
        this.maxOpenAILimit = 10;
    }

    async generateText(prompt, metadata = {}, options = {}) {
        const { userId, isPremiumUser } = metadata;
        const errors = [];

        // 1. Try OpenRouter
        if (keyManager.openRouterKeys.length > 0) {
            try {
                return await this._tryOpenRouter(prompt, metadata, options);
            } catch (error) {
                console.warn('[AIRouter] OpenRouter failed:', error.message);
                errors.push(`OpenRouter: ${error.message}`);
            }
        } else {
            errors.push('OpenRouter: No active OpenRouter API keys configured.');
        }

        // 2. Try OpenAI if allowed
        let canUseOpenAI = false;

        if (keyManager.getOpenAIKey()) {
            try {
                canUseOpenAI = await this._canUseOpenAI(
                    userId,
                    isPremiumUser
                );
            } catch (error) {
                console.warn('[AIRouter] OpenAI eligibility check failed:', error.message);
            }
        }

        if (canUseOpenAI) {
            try {
                return await this._tryOpenAI(prompt, metadata, options);
            } catch (error) {
                console.warn('[AIRouter] OpenAI failed:', error.message);
                errors.push(`OpenAI: ${error.message}`);
            }
        }

        // 3. Try Gemini (with multi-model fallback)
        try {
            return await this._tryGemini(prompt, metadata, options);
        } catch (error) {
            console.error('[AIRouter] Gemini failed:', error.message);
            errors.push(`Gemini: ${error.message}`);
        }

        // 4. Try Groq fallback
        if (keyManager.getGroqKey()) {
            try {
                return await this._tryGroq(prompt, metadata, options);
            } catch (error) {
                console.error('[AIRouter] Groq failed:', error.message);
                errors.push(`Groq: ${error.message}`);
            }
        } else {
            errors.push('Groq: GROQ_API_KEY is not configured.');
        }

        // Log diagnostic details on the backend only.
        console.error('[AIRouter] All providers failed:', errors);

        throw new Error(
            'AI service temporarily unavailable. Check backend logs for provider errors.'
        );
    }

    async _tryOpenRouter(prompt, metadata, options = {}) {
        const systemPrompt =
            metadata.systemPrompt || 'You are a helpful assistant.';

        let attempts = 0;
        const maxAttempts = 3;

        while (attempts < maxAttempts) {
            const apiKey = keyManager.getOpenRouterKey();

            if (!apiKey) {
                throw new Error('No active OpenRouter API keys configured.');
            }

            try {
                const response = await axios.post(
                    'https://openrouter.ai/api/v1/chat/completions',
                    {
                        model: options.model || 'openai/gpt-4o-mini',
                        messages: [
                            { role: 'system', content: systemPrompt },
                            { role: 'user', content: prompt }
                        ],
                        temperature: options.temperature ?? 0.7,
                        max_tokens: options.max_tokens ?? 4096,
                        ...(options.response_format && {
                            response_format: options.response_format
                        })
                    },
                    {
                        headers: {
                            Authorization: `Bearer ${apiKey}`,
                            'HTTP-Referer': 'https://interview-ai.app',
                            'X-Title': 'Interviewer Club',
                            'Content-Type': 'application/json'
                        },
                        timeout: 60000
                    }
                );

                const text = response.data?.choices?.[0]?.message?.content;

                if (typeof text !== 'string' || !text.trim()) {
                    throw new Error('OpenRouter returned an empty response.');
                }

                await this._logUsage(metadata.userId, 'openrouter', 'success');
                return text;
            } catch (error) {
                attempts++;
                keyManager.reportFailure(apiKey, error);

                const detail =
                    error.response?.data?.error?.message ||
                    error.message;

                console.warn(
                    `[AIRouter] OpenRouter attempt ${attempts} failed:`,
                    detail
                );

                if (attempts >= maxAttempts) {
                    throw new Error(detail);
                }
            }
        }

        throw new Error('All OpenRouter attempts failed.');
    }

    async _tryOpenAI(prompt, metadata, options = {}) {
        const apiKey = keyManager.getOpenAIKey();

        if (!apiKey) {
            throw new Error('OPENAI_API_KEY is not configured.');
        }

        const response = await axios.post(
            'https://api.openai.com/v1/chat/completions',
            {
                model: options.model || this.fallbackModel,
                messages: [
                    {
                        role: 'system',
                        content: metadata.systemPrompt || 'You are a helpful assistant.'
                    },
                    { role: 'user', content: prompt }
                ],
                temperature: options.temperature ?? 0.7,
                max_tokens: options.max_tokens ?? 4096,
                ...(options.response_format && {
                    response_format: options.response_format
                })
            },
            {
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: 60000
            }
        );

        const text = response.data?.choices?.[0]?.message?.content;

        if (typeof text !== 'string' || !text.trim()) {
            throw new Error('OpenAI returned an empty response.');
        }

        await this._logUsage(metadata.userId, 'openai', 'success');
        return text;
    }

    async _tryGemini(prompt, metadata, options = {}) {
        const requestedModel = options.model;
        const primaryModels = [
            ...(typeof requestedModel === 'string' && requestedModel.startsWith('gemini-')
                ? [requestedModel]
                : []),
            this.geminiModel,
            ...this.geminiFallbackModels
        ].filter((modelName, index, arr) => modelName && arr.indexOf(modelName) === index);

        const maxKeyAttempts = Math.max(keyManager.geminiKeys.length, 1);
        const triedKeys = new Set();
        let lastErrorMessage = 'No active Gemini keys found. Check GEMINI_API_KEY or GOOGLE_AI_API_KEY.';

        for (let keyAttempt = 0; keyAttempt < maxKeyAttempts; keyAttempt++) {
            const apiKey = keyManager.getGeminiKey();

            if (!apiKey || triedKeys.has(apiKey)) {
                break;
            }
            triedKeys.add(apiKey);

            const genAI = new GoogleGenerativeAI(apiKey);
            const attemptedModels = new Set();
            let keyFailed = false;

            const tryModelList = async (modelsList) => {
                for (const modelName of modelsList) {
                    if (!modelName || attemptedModels.has(modelName)) {
                        continue;
                    }
                    attemptedModels.add(modelName);

                    const model = genAI.getGenerativeModel({
                        model: modelName,
                        systemInstruction: metadata.systemPrompt || undefined,
                        generationConfig: {
                            temperature: options.temperature ?? 0.7,
                            maxOutputTokens: options.max_tokens ?? 4096,
                            ...(options.response_format?.type === 'json_object' && {
                                responseMimeType: 'application/json'
                            })
                        }
                    });

                    try {
                        const result = await model.generateContent(prompt);
                        const text = result.response.text();

                        if (!text || !text.trim()) {
                            throw new Error('Gemini returned an empty response.');
                        }

                        await this._logUsage(metadata.userId, 'gemini', 'success');
                        return text;
                    } catch (error) {
                        const detail =
                            error.response?.data?.error?.message ||
                            error.message;
                        lastErrorMessage = `Model ${modelName}: ${detail}`;

                        console.warn(`[AIRouter] Gemini ${modelName} failed:`, detail);

                        const status = error.status || error.response?.status;
                        const isKeyError =
                            status === 401 ||
                            status === 403 ||
                            status === 429 ||
                            /quota|rate_limit|api key|429/i.test(detail || '');

                        if (isKeyError) {
                            keyManager.reportFailure(apiKey, error);
                            keyFailed = true;
                            return null;
                        }
                    }
                }
                return null;
            };

            const primaryText = await tryModelList(primaryModels);
            if (primaryText) {
                return primaryText;
            }

            if (!keyFailed) {
                const discoveredModels = await discoverGeminiModels(apiKey);
                if (discoveredModels.length > 0) {
                    const discoveredText = await tryModelList(discoveredModels);
                    if (discoveredText) {
                        return discoveredText;
                    }
                }
            }
        }

        throw new Error(lastErrorMessage);
    }

    async _tryGroq(prompt, metadata, options = {}) {
        const apiKey = keyManager.getGroqKey();

        if (!apiKey) {
            throw new Error('GROQ_API_KEY is not configured.');
        }

        const systemPrompt =
            metadata.systemPrompt || 'You are a helpful assistant.';

        const { content } = await generateWithGroq(systemPrompt, prompt, {
            apiKey,
            model: options.model,
            temperature: options.temperature,
            max_tokens: options.max_tokens,
            response_format: options.response_format
        });

        await this._logUsage(metadata.userId, 'groq', 'success');
        return content;
    }

    async _canUseOpenAI(userId, isPremiumUser) {
        if (!userId) return false;
        if (isPremiumUser) return true;

        const date = new Date().toISOString().split('T')[0];

        try {
            const log = await AIUsageLog.findOne({ userId, date });

            if (!log) return true;

            return (log.openaiCount || 0) < this.maxOpenAILimit;
        } catch (error) {
            console.error('[AIRouter] Error checking OpenAI limits:', error.message);
            return false;
        }
    }

    async _logUsage(userId, provider, status) {
        if (!userId) return;

        const date = new Date().toISOString().split('T')[0];

        try {
            await AIUsageLog.findOneAndUpdate(
                { userId, date },
                {
                    $inc: {
                        openaiCount: provider === 'openai' ? 1 : 0,
                        openRouterCount: provider === 'openrouter' ? 1 : 0
                    },
                    $push: {
                        requests: {
                            provider,
                            status,
                            timestamp: new Date()
                        }
                    }
                },
                { upsert: true, new: true }
            );
        } catch (error) {
            // Usage logging must not break successful AI responses.
            console.error('[AIRouter] Failed to log AI usage:', error.message);
        }
    }
}

module.exports = new AIRouter();
