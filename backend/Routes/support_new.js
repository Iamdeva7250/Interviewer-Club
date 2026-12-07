const express = require('express');
const router = express.Router();
const {
  sendSupportEmailToTeam,
  sendSupportAutoReply
} = require('../utils/emailService');
const { chatWithAI } = require('../utils/gemini');

// ==========================================
// Generate AI auto-reply using Gemini
// ==========================================
async function generateAutoReplyMessage(supportRequest) {
  const { name, category, subject, message, priority } = supportRequest;

  const aiPrompt = `You are a professional customer support representative for Interviewer Club, an interview preparation platform.

Generate a personalized auto-reply email response for a support request with the following details:

- Customer Name: ${name}
- Category: ${category}
- Subject: ${subject}
- Priority: ${priority}
- Customer Message: ${message}

Requirements for the response:
1. Be professional, empathetic, and helpful
2. Acknowledge their specific issue/question
3. Provide relevant helpful tips or guidance if applicable
4. Set appropriate expectations for response time based on priority
5. Keep it concise but warm
6. Include next steps if relevant
7. Don't use markdown formatting (plain text only for email)

The response should be the email body content only, starting with a greeting and ending with a professional signature.`;

  try {
    const aiResponse = await chatWithAI(aiPrompt, 'support');

    return aiResponse.replace(/[*#`_]/g, '');
  } catch (error) {
    console.error('AI auto-reply generation failed:', error);

    // Fallback response if AI generation fails
    return `Hello ${name},

Thank you for contacting Interviewer Club support! We have received your message regarding "${subject}" and appreciate you taking the time to reach out.

Our support team will review your request and get back to you soon. ${
      priority === 'urgent'
        ? 'Since this is marked as urgent, we aim to respond within 4 hours.'
        : priority === 'high'
          ? 'We aim to respond to high priority requests within 8 hours.'
          : 'We typically respond within 24 hours during business days.'
    }

In the meantime, feel free to explore our FAQ section or documentation for immediate answers to common questions.

Best regards,
The Interviewer Club Support Team`;
  }
}

// ==========================================
// Contact Support
// Uses the centralized Brevo email service
// ==========================================
router.post('/contact', async (req, res) => {
  try {
    const {
      name,
      email,
      subject,
      category,
      message,
      priority
    } = req.body;

    // Validate required fields
    if (!name || !email || !subject || !message) {
      return res.status(400).json({
        success: false,
        message: 'All required fields must be filled'
      });
    }

    console.log('========================================');
    console.log('📩 Processing support request');
    console.log('Customer:', email);
    console.log('Subject:', subject);
    console.log('========================================');

    // ==========================================
    // Generate AI auto-reply
    // ==========================================
    console.log('🤖 Generating AI auto-reply...');

    const aiAutoReply = await generateAutoReplyMessage({
      name,
      category,
      subject,
      message,
      priority
    });

    console.log('✅ AI auto-reply generated successfully');

    // ==========================================
    // Send support request to support team
    // Uses Brevo through emailService.js
    // ==========================================
    console.log('📤 Sending support email to team...');

    const supportEmailResult = await sendSupportEmailToTeam(
      name,
      email,
      subject,
      category,
      priority,
      message
    );

    if (!supportEmailResult.success) {
      console.error(
        '❌ Failed to send support email:',
        supportEmailResult.error
      );

      return res.status(500).json({
        success: false,
        message:
          'Failed to send your support request. Please try again later.'
      });
    }

    console.log(
      '✅ Support email sent successfully:',
      supportEmailResult.messageId || 'Message ID unavailable'
    );

    // ==========================================
    // Send AI auto-reply to customer
    // ==========================================
    console.log('📤 Sending AI auto-reply to customer...');

    const autoReplyResult = await sendSupportAutoReply(
      name,
      email,
      subject,
      category,
      priority,
      aiAutoReply,
      message
    );

    if (!autoReplyResult.success) {
      // Support request itself was successful.
      // Auto-reply failure should not fail the whole request.
      console.error(
        '⚠️ Failed to send AI auto-reply:',
        autoReplyResult.error
      );
    } else {
      console.log(
        '✅ AI auto-reply sent successfully:',
        autoReplyResult.messageId || 'Message ID unavailable'
      );
    }

    // ==========================================
    // Success response
    // ==========================================
    return res.status(200).json({
      success: true,
      message:
        'Your support request has been submitted successfully. You should receive an AI-powered automated response shortly!'
    });

  } catch (error) {
    console.error('❌ Support endpoint error:', error);

    return res.status(500).json({
      success: false,
      message:
        error.message ||
        'Failed to submit support request. Please try again or contact us directly.'
    });
  }
});

// ==========================================
// Get support statistics
// ==========================================
router.get('/stats', async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      data: {
        totalRequests: 0,
        pendingRequests: 0,
        resolvedRequests: 0,
        averageResponseTime: '2 hours',
        aiResponsesGenerated: 0
      }
    });
  } catch (error) {
    console.error('Support stats error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch support statistics'
    });
  }
});

// ==========================================
// Test Support AI
// ==========================================
router.post('/test-ai', async (req, res) => {
  try {
    const testRequest = {
      name: 'Test User',
      category: 'technical',
      subject: 'Code execution not working',
      message:
        'I am having trouble with the code editor. It shows compilation errors.',
      priority: 'medium'
    };

    const aiResponse = await generateAutoReplyMessage(testRequest);

    return res.status(200).json({
      success: true,
      aiResponse
    });
  } catch (error) {
    console.error('AI test error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to test AI functionality'
    });
  }
});

module.exports = router;