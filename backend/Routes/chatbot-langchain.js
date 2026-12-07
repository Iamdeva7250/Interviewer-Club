const express = require('express');
const router = express.Router();
const { createChatbotChain } = require('../utils/langchain-chains');
const { checkFeatureEnabled } = require('../middlewares/featureAuth');
const { identifyUser } = require('../middlewares/auth');
const { logAIUsage } = require('../utils/aiLogger');

// Store chat sessions in memory (use Redis in production)
const chatSessions = new Map();
const sessionTimestamps = new Map();

// Cleanup old sessions every 10 minutes (1 hour max age)
const SESSION_MAX_AGE = 3600000; // 1 hour
setInterval(() => {
    const now = Date.now();
    for (const [sessionId, timestamp] of sessionTimestamps) {
        if (now - timestamp > SESSION_MAX_AGE) {
            chatSessions.delete(sessionId);
            sessionTimestamps.delete(sessionId);
            console.log(`🧹 Cleaned up chat session: ${sessionId}`);
        }
    }
}, 600000); // Every 10 minutes

// POST /api/chatbot/ask
router.post('/ask', checkFeatureEnabled('ai_chatbot'), identifyUser, async (req, res) => {
    try {
        const { message, context = 'general', sessionId = 'default' } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Message is required'
            });
        }

        // Update session timestamp
        const scopedSessionId = `${req.user?._id?.toString() || 'anonymous'}:${sessionId}`;
        sessionTimestamps.set(scopedSessionId, Date.now());

        // Get or create chat chain for this session
        let chatChain = chatSessions.get(scopedSessionId);
        if (!chatChain) {
            chatChain = await createChatbotChain(scopedSessionId);
            chatSessions.set(scopedSessionId, chatChain);
            console.log(`✨ Created new chat session: ${scopedSessionId}`);
        }

        // Invoke the chain with the user's message
        const response = await chatChain.invoke({
            input: message
        }, {
            configurable: {
                userId: req.user?._id?.toString(),
                isPremiumUser: req.user?.role === 'owner' || req.user?.role === 'admin'
            }
        });

        // Log AI Usage
        // Check if user info is passed? 'ask' endpoint body often doesn't have it unless auth middleware is used.
        // This middleware is `checkFeatureEnabled` only.
        // We need auth middleware to get req.user.
        // If not authenticated, we can't log userId.
        // But let's check headers or body for 'userId' or 'userEmail' just in case client sends it?
        // Or updated route to use 'authenticateToken'?
        // For now, only log if req.user exists.
        if (req.user) {
            logAIUsage(req.user._id, 'openrouter', 'gpt-4o-mini', 'success');
        }

        res.json({
            success: true,
            response: response.response,
            timestamp: new Date().toISOString(),
            sessionId: sessionId
        });

    } catch (error) {
        console.error('Chatbot error:', error);
        const isProviderUnavailable = error.message?.includes('Service busy') ||
            error.message?.includes('temporarily unavailable') ||
            error.message?.includes('not configured');

        res.status(isProviderUnavailable ? 503 : 500).json({
            success: false,
            message: isProviderUnavailable
                ? 'The AI assistant is temporarily unavailable. Please verify the configured AI provider keys.'
                : 'Failed to generate response',
            error: error.message
        });
    }
});

// POST /api/chatbot/clear - Clear chat history
router.post('/clear', identifyUser, async (req, res) => {
    try {
        const { sessionId = 'default' } = req.body;
        const scopedSessionId = `${req.user?._id?.toString() || 'anonymous'}:${sessionId}`;

        if (chatSessions.has(scopedSessionId)) {
            chatSessions.delete(scopedSessionId);
            sessionTimestamps.delete(scopedSessionId);
        }

        res.json({
            success: true,
            message: 'Chat history cleared'
        });
    } catch (error) {
        console.error('Clear chat error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to clear chat history',
            error: error.message
        });
    }
});

// GET /api/chatbot/sessions - Get active sessions
router.get('/sessions', identifyUser, async (req, res) => {
    try {
        const sessionPrefix = `${req.user?._id?.toString() || 'anonymous'}:`;
        const activeSessions = Array.from(chatSessions.keys())
            .filter((scopedSessionId) => scopedSessionId.startsWith(sessionPrefix))
            .map((scopedSessionId) => scopedSessionId.slice(sessionPrefix.length));

        res.json({
            success: true,
            sessions: activeSessions,
            count: activeSessions.length
        });
    } catch (error) {
        console.error('Get sessions error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get sessions',
            error: error.message
        });
    }
});

module.exports = router;
