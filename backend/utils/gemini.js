const axios = require('axios');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { generateWithGroq, isGroqConfigured } = require('./groq');

const GEMINI_API_KEY = (
  process.env.GOOGLE_AI_API_KEY ||
  process.env.GEMINI_API_KEY
)?.trim();

if (!GEMINI_API_KEY && !isGroqConfigured()) {
  console.error('[Gemini] Missing GOOGLE_AI_API_KEY and GROQ_API_KEY environment variables.');
}

const genAI = new GoogleGenerativeAI(GEMINI_API_KEY || '');

const GEMINI_MODELS_CACHE_TTL_MS = 10 * 60 * 1000;
const geminiModelCache = new Map();
const NON_TEXT_GEMINI_PATTERN = /embedding|imagen|veo|tts|aqa|robotics|audio|live/i;

// Active Gemini models with fallback chain for high-demand 503 spikes
const GEMINI_MODELS = [
  process.env.GEMINI_MODEL?.trim(),
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
].filter((modelName, index, arr) => modelName && arr.indexOf(modelName) === index);

/**
 * Query Google AI API for active generateContent Gemini models available to this key.
 */
async function discoverGeminiModels(apiKey) {
  if (!apiKey) return [];

  const cached = geminiModelCache.get(apiKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.models;
  }

  try {
    const response = await axios.get(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { timeout: 15000 }
    );

    const models = Array.isArray(response.data?.models)
      ? response.data.models
          .filter(
            (m) =>
              Array.isArray(m?.supportedGenerationMethods) &&
              m.supportedGenerationMethods.includes('generateContent') &&
              typeof m?.name === 'string' &&
              !NON_TEXT_GEMINI_PATTERN.test(m.name)
          )
          .map((m) => m.name.replace(/^models\//, ''))
          .sort((a, b) => {
            const rank = (name) => {
              if (name.includes('flash-lite')) return 1;
              if (name.includes('flash')) return 0;
              if (name.includes('pro')) return 2;
              return 3;
            };
            return rank(a) - rank(b) || b.localeCompare(a);
          })
      : [];

    if (models.length > 0) {
      geminiModelCache.set(apiKey, {
        models,
        expiresAt: Date.now() + GEMINI_MODELS_CACHE_TTL_MS,
      });
      return models;
    }
  } catch (err) {
    console.warn('[Gemini] Failed to discover models:', err.response?.data?.error?.message || err.message);
  }

  return [];
}

/**
 * Robust execution with multi-model Gemini (including live discovery) and Groq fallback
 */
async function generateWithFallback(systemPrompt, userPrompt, jsonMode = false) {
  if (!GEMINI_API_KEY && !isGroqConfigured()) {
    throw new Error('GOOGLE_AI_API_KEY missing. Set it in your backend .env');
  }

  let lastErr;
  const attempted = new Set();

  const tryGeminiList = async (modelsList) => {
    for (const modelName of modelsList) {
      if (!modelName || attempted.has(modelName)) continue;
      attempted.add(modelName);

      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          systemInstruction: systemPrompt || undefined,
          generationConfig: {
            temperature: 0.7,
            ...(jsonMode && { responseMimeType: 'application/json' }),
          },
        });

        const result = await model.generateContent(userPrompt);
        const text = result.response.text();

        if (!text) {
          throw new Error(`Empty response from model ${modelName}`);
        }

        return { content: text, usedModel: modelName };
      } catch (err) {
        lastErr = err;
        console.warn(`[Gemini] Error with model "${modelName}":`, err.message);
      }
    }
    return null;
  };

  if (GEMINI_API_KEY) {
    const primaryResult = await tryGeminiList(GEMINI_MODELS);
    if (primaryResult) return primaryResult;

    const discovered = await discoverGeminiModels(GEMINI_API_KEY);
    if (discovered.length > 0) {
      const discoveredResult = await tryGeminiList(discovered);
      if (discoveredResult) return discoveredResult;
    }
  }

  if (isGroqConfigured()) {
    try {
      return await generateWithGroq(systemPrompt, userPrompt, { jsonMode });
    } catch (groqErr) {
      lastErr = groqErr;
    }
  }

  throw lastErr || new Error('All AI models failed');
}

// Clean markdown formatting artifacts
function cleanText(text) {
  return text
    .replace(/[*#@!\$>]+/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Parse markdown answer into parts: text/code
function parseAnswer(answerText) {
  const lines = answerText.split('\n');
  const parts = [];

  let current = { type: 'text', content: '' };
  let isInCodeBlock = false;
  let codeLang = '';

  for (const line of lines) {
    const codeBlockMatch = line.trim().match(/^```(\w+)?/);

    if (codeBlockMatch) {
      if (isInCodeBlock) {
        parts.push({
          type: 'code',
          content: current.content.trim(),
          language: codeLang || 'plaintext',
        });
        current = { type: 'text', content: '' };
        codeLang = '';
      } else {
        if (current.content.trim()) {
          parts.push({
            type: 'text',
            content: cleanText(current.content),
          });
        }
        current = { type: 'code', content: '' };
        codeLang = codeBlockMatch[1] || 'plaintext';
      }

      isInCodeBlock = !isInCodeBlock;
    } else {
      current.content += line + '\n';
    }
  }

  if (current.content.trim()) {
    parts.push({
      type: isInCodeBlock ? 'code' : 'text',
      content: cleanText(current.content),
      ...(isInCodeBlock && { language: codeLang || 'plaintext' }),
    });
  }

  return parts;
}

// Helper to reliably extract JSON object or array
function extractJson(text) {
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const firstBrace = cleaned.search(/[\{\[]/);
    const lastBrace = cleaned.search(/[\}\]][^}]*$/);
    if (firstBrace !== -1 && lastBrace !== -1) {
      const slice = cleaned.substring(firstBrace, lastBrace + 1);
      return JSON.parse(slice);
    }
    throw err;
  }
}

// Generate Q&A from Gemini
async function generateInterviewQuestions(title, tag, experience, desc) {
  const systemPrompt = `You are an expert interviewer. Generate structured technical interview questions with detailed answers.`;
  const userPrompt = `Generate 5 structured technical interview questions on the topic "${title}" under the tag [${tag}], tailored for a candidate with ${experience} of experience.

For each question:
- Start with numbered formatting (e.g., 1. Question text).
- Follow each question with a detailed answer in markdown format.
- Include bullet points, explanations, and code blocks wrapped in triple backticks where applicable.

Strict formatting: 1 question per section.`;

  try {
    const { content } = await generateWithFallback(systemPrompt, userPrompt);

    const qaSections = content
      .split(/\n(?=\d+\.\s)/)
      .filter(Boolean)
      .map((entry) => {
        const [qLine, ...aLines] = entry.trim().split('\n');
        const question = qLine.replace(/^\d+\.\s*/, '').trim();
        const answerText = aLines.join('\n').trim();

        return {
          question: cleanText(question),
          answerParts: parseAnswer(answerText),
        };
      });

    return qaSections;
  } catch (err) {
    console.error('Gemini question generation failed:', err);
    throw err;
  }
}

// Chat with AI function
async function chatWithAI(userMessage, context = 'general') {
  let systemPrompt = '';

  switch (context) {
    case 'interview_preparation':
      systemPrompt = `You are an expert Interview AI Assistant specializing in:
- Technical interview preparation (coding, algorithms, system design)
- Behavioral interview guidance (STAR method, leadership examples)
- Resume and profile optimization
- Salary negotiation strategies
- Industry-specific interview tips
- Mock interview practice

Provide detailed, actionable advice with examples when appropriate. Use markdown formatting for better readability.`;
      break;
    default:
      systemPrompt = 'You are a helpful AI assistant. Provide clear and concise responses using markdown formatting.';
  }

  try {
    const { content } = await generateWithFallback(systemPrompt, userMessage);
    return content;
  } catch (error) {
    console.error('Gemini chat error:', error);
    throw new Error('Failed to generate AI response');
  }
}

// Generate a single detailed answer
async function generateAnswer(question, title, tag, experience) {
  const systemPrompt = 'You are a senior technical interviewer helping candidates prepare for interviews.';
  const userPrompt = `Generate a detailed, technical answer for the interview question: "${question}" for the topic "${title}" [${tag}] aimed at a candidate with ${experience} experience. Include clear structure and code examples (wrapped in triple backticks) if relevant.`;

  try {
    const { content } = await generateWithFallback(systemPrompt, userPrompt);
    return parseAnswer(content);
  } catch (error) {
    console.error('Gemini generateAnswer error:', error);
    throw new Error('Failed to generate answer');
  }
}

// Generate 3 more Q&A pairs
async function generateMoreQuestions(title, tag, experience) {
  const systemPrompt = 'You are a senior technical interviewer creating interview questions with detailed answers.';
  const userPrompt = `Generate 3 more technical interview questions with detailed answers on "${title}" [${tag}] for a candidate with ${experience} experience.

Format EXACTLY like this:
1. What is [technical concept]?
[Detailed answer with code examples if needed]

2. How does [another concept] work?
[Detailed answer with code examples if needed]

3. Explain [concept]?
[Detailed answer with code examples if needed]`;

  try {
    const { content } = await generateWithFallback(systemPrompt, userPrompt);

    const generatedQnA = content
      .split(/\n(?=\d+\.\s)/)
      .map((entry) => {
        const [qLine, ...aLines] = entry.trim().split('\n');
        const question = qLine.replace(/^\d+\.\s*/, '').trim();
        const answer = aLines.join('\n').trim();
        const answerParts = parseAnswer(answer);
        return { question, answerParts };
      })
      .filter((qa) => qa.question && qa.answerParts.length);

    return generatedQnA;
  } catch (error) {
    console.error('Gemini generateMoreQuestions error:', error);
    throw new Error('Failed to generate more questions');
  }
}

// Summarize text in 2-3 sentences
async function summarizeText(text) {
  const systemPrompt = 'You are a helpful assistant that creates concise summaries.';
  const userPrompt = `Summarize the following technical answer in 2-3 sentences:\n\n"${text}"`;

  try {
    const { content } = await generateWithFallback(systemPrompt, userPrompt);
    return content;
  } catch (error) {
    console.error('Gemini summarizeText error:', error);
    throw new Error('Failed to generate summary');
  }
}

// Extract candidate profile from raw resume PDF text
async function extractResumeProfile(rawText) {
  if (!rawText || rawText.trim().length < 50) {
    console.warn('[ResumeParser] rawText is too short (< 50 chars). Skipping extraction.');
    return {};
  }

  const trimmedText = rawText.trim().substring(0, 6000);
  const systemPrompt = `You are an expert resume parser. Respond strictly with valid JSON.`;

  const userPrompt = `Extract structured information from this resume text into JSON:
{
  "summary": "2-3 sentence summary",
  "education": ["..."],
  "skills": ["..."],
  "projects": [{"title": "...", "description": "...", "technologies": ["..."]}],
  "workExperience": [{"company": "...", "role": "...", "duration": "...", "highlights": ["..."]}],
  "certifications": ["..."]
}

RESUME TEXT:
${trimmedText}`;

  try {
    const { content } = await generateWithFallback(systemPrompt, userPrompt, true);
    return extractJson(content);
  } catch (err) {
    console.error('[ResumeParser] Failed to extract profile from resume:', err.message);
    return {};
  }
}

// Generate mock interview questions
async function generateMockInterviewData(skills, degree, interviewType, difficulty, focusArea, questionCount = 5, options = {}) {
  const { jobRole = 'General', jobExperience = 0, resumeContext = '', candidateProfile = null, branch = 'computer' } = options;

  const profileSkills = Array.isArray(candidateProfile?.skills) ? candidateProfile.skills.join(', ') : '';
  const condensedResumeContext = String(resumeContext || '').slice(0, 1200);

  const systemPrompt = `You are an expert technical interviewer. You always respond ONLY with a valid JSON array.`;
  const userPrompt = `Generate exactly ${questionCount} ${difficulty}-level ${interviewType} interview questions for a candidate with:
- Degree: ${degree}
- Branch: ${branch} Engineering
- Skills: ${skills}
- Job Role: ${jobRole}
- Experience: ${jobExperience} years
- Focus Area: ${focusArea}
- Resume Skills: ${profileSkills || 'N/A'}
- Resume Summary: ${condensedResumeContext || 'N/A'}

Return ONLY a JSON array following this schema:
[
  {
    "question": "The interview question text",
    "ideal_answer": "A concise ideal answer for evaluation reference"
  }
]`;

  try {
    const { content } = await generateWithFallback(systemPrompt, userPrompt, true);
    const questions = extractJson(content);
    return Array.isArray(questions) ? questions : [];
  } catch (err) {
    console.error('[MockInterview] generateMockInterviewData failed:', err.message);
    throw err;
  }
}

// Generate overall interview feedback
async function generateInterviewFeedback(interview, transcript) {
  const transcriptText = Array.isArray(transcript)
    ? transcript.map(t => `${t.role === 'user' ? 'Candidate' : 'Interviewer'}: ${t.text}`).join('\n')
    : String(transcript || '');

  const questionsList = (interview.mockInterviewResult || [])
    .map((q, i) => `Q${i + 1}: ${q.question}\nIdeal Answer: ${q.correctAnswer || 'N/A'}`)
    .join('\n\n');

  const systemPrompt = `You are a strict Principal Engineering Manager from a top-tier tech company. Evaluate the interview transcript critically. Return ONLY valid JSON.`;
  const userPrompt = `Perform an evaluation of this ${interview.interviewType} interview (Difficulty: ${interview.difficulty}, Focus: ${interview.focusArea || ''}).

CANDIDATE:
- Degree: ${interview.degree || ''}
- Skills: ${interview.skills || ''}

QUESTIONS & IDEAL ANSWERS:
${questionsList}

TRANSCRIPT:
${transcriptText.substring(0, 8000)}


IMPORTANT RULES FOR QUESTION FEEDBACK:
- Return exactly one feedback object for each supplied interview question.
- Preserve the original question order exactly as listed under QUESTIONS & IDEAL ANSWERS.
- Copy each question's text exactly as provided.
- Match each candidate answer from the TRANSCRIPT to the correct interview question.
- Evaluate only the candidate's actual response. Do not invent answers.
- If the candidate did not answer a question, set "userAnswer" to an empty string and explain this in "feedback".
- Do not mix answers, ratings, strengths, or improvements between questions.
- Return valid JSON only. Do not include Markdown or extra text.

Return ONLY JSON matching:
{
  "score": 0-100,
  "overallSummary": "summary string",
  "strengths": ["string"],
  "weaknesses": ["string"],
  "improvements": ["string"],
  "communicationScore": 1-10,
  "technicalScore": 1-10,
  "problemSolvingScore": 1-10,
  "confidenceScore": 1-10,
  "starMethodAdherence": 1-10,
  "skillGaps": [{"skill": "string", "level": "string", "recommendation": "string"}],
  "feedback": [{
    "question": "string",
    "userAnswer": "string",
    "feedback": "string",
    "rating": 1-10,
    "strengths": ["string"],
    "improvements": ["string"],
    "idealApproach": "string",
    "rewrittenAnswer": "string"
  }],
  "overallRecommendations": [{"category": "string", "tip": "string", "priority": "High|Medium|Low"}],
  "interviewReadiness": "Not Ready|Needs More Practice|Almost Ready|Interview Ready|Exceptional",
  "nextSteps": ["string"]
}`;

  try {
    const { content } = await generateWithFallback(systemPrompt, userPrompt, true);
    return extractJson(content);
  } catch (err) {
    console.error('[MockInterview] generateInterviewFeedback failed:', err.message);
    return {
      score: 50,
      overallSummary: 'Feedback generation encountered an error. Please review manually.',
      strengths: ['Completed interview session'],
      weaknesses: ['Unable to analyze full transcript details'],
      improvements: ['Practice structured technical delivery'],
      communicationScore: 5,
      technicalScore: 5,
      problemSolvingScore: 5,
      confidenceScore: 5,
      starMethodAdherence: 5,
      skillGaps: [],
      feedback: [],
      overallRecommendations: [],
      interviewReadiness: 'Needs More Practice',
      nextSteps: ['Retake the interview']
    };
  }
}

// Generate job postings
async function generateJobs(role, branch = '') {
  const systemPrompt = `You are a professional IT Career Recruiter. Always respond with ONLY valid JSON objects.`;
  const userPrompt = `Generate exactly 6 realistic job openings for "${role}" in INDIA (${branch} Engineering).
Split them into 3 'freshers' (0-2 years) and 3 'experienced' (3+ years).
Use real top Indian companies/MNCs and their actual careers landing page URL.

Return ONLY JSON:
{
  "freshers": [
    {
      "companyName": "Company",
      "role": "${role} Entry Level",
      "location": "City",
      "salary": "₹4L - ₹7L",
      "description": "Short description",
      "applyUrl": "https://..."
    }
  ],
  "experienced": [
    {
      "companyName": "Company",
      "role": "Senior ${role}",
      "location": "City",
      "salary": "₹20L - ₹35L",
      "description": "Short description",
      "applyUrl": "https://..."
    }
  ]
}`;

  try {
    const { content } = await generateWithFallback(systemPrompt, userPrompt, true);
    return extractJson(content);
  } catch (err) {
    console.error('[JobSearch] generateJobs failed:', err.message);
    throw err;
  }
}

module.exports = {
  discoverGeminiModels,
  generateInterviewQuestions,
  chatWithAI,
  generateAnswer,
  generateMoreQuestions,
  summarizeText,
  extractResumeProfile,
  generateMockInterviewData,
  generateInterviewFeedback,
  generateJobs,
};