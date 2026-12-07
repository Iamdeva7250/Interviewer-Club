
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const MockInterview = require('../models/MockInterview');
const {
    generateMockInterviewData,
    generateInterviewFeedback,
    extractResumeProfile
} = require('../utils/gemini');
const { authenticateToken } = require('../middlewares/auth');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const { checkFeatureEnabled } = require('../middlewares/featureAuth');

router.use(checkFeatureEnabled('mock_interview'));

// ============================================================
// CONFIGURATION
// ============================================================

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const normalizeList = (items = []) => {
    if (!Array.isArray(items)) return [];

    return [
        ...new Set(
            items
                .map((item) => String(item || '').trim())
                .filter(Boolean)
        )
    ];
};

const isMeaningfulText = (value, minLen = 20) =>
    typeof value === 'string' && value.trim().length >= minLen;

const pickFirstLines = (text, maxLines = 3) => {
    if (!text) return [];

    return text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && line.length > 3)
        .slice(0, maxLines);
};

const extractSectionLines = (text, headingPattern) => {
    if (!text) return [];

    const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    const startIndex = lines.findIndex((line) =>
        headingPattern.test(line)
    );

    if (startIndex === -1) return [];

    const result = [];

    for (let i = startIndex + 1; i < lines.length; i += 1) {
        const line = lines[i];

        if (
            /^(education|skills|experience|work experience|projects?|certifications?|summary|profile|objective)\b/i.test(line)
        ) {
            break;
        }

        result.push(line.replace(/^[-*•]\s*/, '').trim());

        if (result.length >= 8) break;
    }

    return result.filter(Boolean);
};

const normalizeProjects = (projects = []) => {
    if (!Array.isArray(projects)) return [];

    return projects
        .map((project) => {
            if (!project || typeof project !== 'object') return null;

            return {
                title: String(project.title || '').trim(),
                description: String(project.description || '').trim(),
                technologies: normalizeList(project.technologies || [])
            };
        })
        .filter(
            (project) =>
                project &&
                (
                    project.title ||
                    project.description ||
                    project.technologies.length > 0
                )
        );
};

const normalizeWorkExperience = (items = []) => {
    if (!Array.isArray(items)) return [];

    return items
        .map((item) => {
            if (!item || typeof item !== 'object') return null;

            return {
                company: String(item.company || '').trim(),
                role: String(item.role || '').trim(),
                duration: String(item.duration || '').trim(),
                highlights: normalizeList(item.highlights || [])
            };
        })
        .filter(
            (item) =>
                item &&
                (
                    item.company ||
                    item.role ||
                    item.duration ||
                    item.highlights.length > 0
                )
        );
};

const mergeCandidateProfiles = (baseProfile = {}, fallbackProfile = {}) => {
    const merged = {
        summary: '',
        education: [],
        skills: [],
        projects: [],
        workExperience: [],
        certifications: []
    };

    merged.summary = isMeaningfulText(baseProfile.summary)
        ? baseProfile.summary.trim()
        : String(fallbackProfile.summary || '').trim();

    merged.education = normalizeList([
        ...(Array.isArray(baseProfile.education) ? baseProfile.education : []),
        ...(Array.isArray(fallbackProfile.education) ? fallbackProfile.education : [])
    ]);

    merged.skills = normalizeList([
        ...(Array.isArray(baseProfile.skills) ? baseProfile.skills : []),
        ...(Array.isArray(fallbackProfile.skills) ? fallbackProfile.skills : [])
    ]);

    merged.certifications = normalizeList([
        ...(Array.isArray(baseProfile.certifications)
            ? baseProfile.certifications
            : []),
        ...(Array.isArray(fallbackProfile.certifications)
            ? fallbackProfile.certifications
            : [])
    ]);

    merged.projects = [
        ...normalizeProjects(baseProfile.projects),
        ...normalizeProjects(fallbackProfile.projects)
    ].slice(0, 6);

    merged.workExperience = [
        ...normalizeWorkExperience(baseProfile.workExperience),
        ...normalizeWorkExperience(fallbackProfile.workExperience)
    ].slice(0, 6);

    return merged;
};

const buildFallbackProfileFromText = (resumeText, explicitSkills) => {
    const fallback = {
        summary: '',
        education: [],
        skills: [],
        projects: [],
        workExperience: [],
        certifications: []
    };

    if (!resumeText) {
        fallback.skills = normalizeList(
            String(explicitSkills || '').split(',')
        );

        return fallback;
    }

    const lines = resumeText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    fallback.summary = lines.slice(0, 3).join(' ').slice(0, 500);

    const educationMatches = lines.filter((line) =>
        /(b\.tech|btech|m\.tech|mtech|b\.e|bachelor|master|phd|university|college|cgpa|gpa)/i.test(line)
    );

    fallback.education = normalizeList([
        ...extractSectionLines(
            resumeText,
            /^(education|academic background|academics)\b/i
        ),
        ...educationMatches
    ]).slice(0, 6);

    const explicitSkillTokens = String(explicitSkills || '')
        .split(',')
        .map((token) => token.trim())
        .filter(Boolean);

    const knownSkillPattern =
        /(javascript|typescript|react|node\.?js|express|mongo(db)?|sql|mysql|postgres|redis|aws|docker|kubernetes|python|java|c\+\+|html|css|tailwind|next\.?js|graphql|rest api)/ig;

    const textMatches = resumeText.match(knownSkillPattern) || [];

    fallback.skills = normalizeList([
        ...explicitSkillTokens,
        ...textMatches
    ]);

    const projectLines = [
        ...extractSectionLines(resumeText, /^projects?\b/i),
        ...lines.filter((line) => /project/i.test(line))
    ].slice(0, 4);

    fallback.projects = projectLines.map((line) => ({
        title: line.slice(0, 80),
        description: line,
        technologies: normalizeList(
            line.match(knownSkillPattern) || []
        )
    }));

    const experienceLines = [
        ...extractSectionLines(
            resumeText,
            /^(experience|work experience|employment|internship)\b/i
        ),
        ...lines.filter((line) =>
            /(intern|engineer|developer|analyst|company|organization|worked at)/i.test(line)
        )
    ].slice(0, 4);

    fallback.workExperience = experienceLines.map((line) => ({
        company: '',
        role: line.slice(0, 90),
        duration: '',
        highlights: []
    }));

    fallback.certifications = normalizeList([
        ...extractSectionLines(resumeText, /^certifications?\b/i),
        ...lines.filter((line) =>
            /(certified|certification|certificate|coursera|udemy|aws|azure|gcp)/i.test(line)
        )
    ]).slice(0, 6);

    return fallback;
};

// ============================================================
// CREATE NEW MOCK INTERVIEW
// POST /api/mock-interview/
// ============================================================

router.post(
    '/',
    authenticateToken,
    upload.single('resume'),
    async (req, res) => {
        try {
            const {
                skills,
                degree,
                interviewType,
                difficulty,
                focusArea,
                questionCount = 5,
                jobRole,
                jobExperience,
                resumeContext,
                branch
            } = req.body;

            if (
                !skills ||
                !degree ||
                !interviewType ||
                !difficulty ||
                !focusArea
            ) {
                return res.status(400).json({
                    error: 'Missing required fields'
                });
            }

            let extractedResumeText = '';
            let candidateProfile = {};

            const resumeParsingMeta = {
                uploaded: Boolean(req.file),
                parsed: false,
                parseError: null
            };

            if (req.file) {
                try {
                    const mimetype = String(
                        req.file.mimetype || ''
                    ).toLowerCase();

                    const originalName = String(
                        req.file.originalname || ''
                    ).toLowerCase();

                    const isLikelyPdf =
                        mimetype.includes('pdf') ||
                        originalName.endsWith('.pdf');

                    if (!isLikelyPdf) {
                        return res.status(400).json({
                            error: 'Only PDF resume files are supported.'
                        });
                    }

                    console.log(
                        '[MockInterview] Parsing uploaded PDF resume...'
                    );

                    const pdfData = await pdfParse(req.file.buffer);

                    extractedResumeText = String(
                        pdfData?.text || ''
                    ).trim();

                    if (extractedResumeText.length >= 50) {
                        console.log(
                            '[MockInterview] Extracting structured candidate profile...'
                        );

                        candidateProfile = await extractResumeProfile(
                            extractedResumeText
                        );

                        resumeParsingMeta.parsed = true;
                    } else {
                        resumeParsingMeta.parseError =
                            'PDF appears scanned/image-only or contains very little selectable text.';
                    }
                } catch (pdfError) {
                    console.error(
                        '[MockInterview] Error parsing PDF:',
                        pdfError.message
                    );

                    resumeParsingMeta.parseError = pdfError.message;
                }
            }

            const profileFallbackText = [
                String(resumeContext || '').trim(),
                extractedResumeText
            ].filter(Boolean).join('\n');

            const fallbackProfile = buildFallbackProfileFromText(
                profileFallbackText,
                skills
            );

            candidateProfile = mergeCandidateProfiles(
                candidateProfile || {},
                fallbackProfile
            );

            if (!isMeaningfulText(candidateProfile.summary)) {
                candidateProfile.summary = pickFirstLines(
                    profileFallbackText,
                    3
                ).join(' ').slice(0, 500);
            }

            if (!isMeaningfulText(candidateProfile.summary)) {
                candidateProfile.summary =
                    `${degree} candidate targeting ${jobRole || 'Software Engineer'} roles with skills in ${String(skills || '').slice(0, 180)}.`;
            }

            const finalResumeContext = [
                String(resumeContext || '').trim(),
                extractedResumeText
                    ? `\n--- RESUME CONTENT ---\n${extractedResumeText.slice(0, 5000)}`
                    : '',
                resumeParsingMeta.parseError
                    ? `\n--- RESUME PARSE NOTE ---\n${resumeParsingMeta.parseError}`
                    : ''
            ].join('').trim();

            const questions = await generateMockInterviewData(
                skills,
                degree,
                interviewType,
                difficulty,
                focusArea,
                questionCount,
                {
                    jobRole,
                    jobExperience,
                    resumeContext: finalResumeContext,
                    candidateProfile,
                    branch
                }
            );

            if (!Array.isArray(questions) || questions.length === 0) {
                return res.status(502).json({
                    error: 'Unable to generate interview questions. Please try again.'
                });
            }

            const mockInterview = new MockInterview({
                userId: req.user._id,
                jsonMockResp: JSON.stringify(questions),

                branch: branch || 'computer',
                skills,
                degree,
                interviewType,
                difficulty,
                focusArea,
                questionCount: questions.length,

                jobPosition: jobRole || 'General',
                jobDesc: skills,
                jobExperience: jobExperience || 0,
                resumeContext: finalResumeContext,

                candidateProfile,

                createdBy: req.user.email,
                status: 'pending',

                mockInterviewResult: questions.map((q) => ({
                    question: q.question,
                    correctAnswer: q.ideal_answer
                }))
            });

            const savedInterview = await mockInterview.save();

            console.log(
                `[MockInterview] Created interview ${savedInterview._id}.`
            );

            return res.status(201).json({
                mockId: savedInterview._id,
                interview: savedInterview,
                resumeParsing: resumeParsingMeta
            });
        } catch (error) {
            console.error(
                'Error creating mock interview:',
                error
            );

            return res.status(500).json({
                error: 'Internal Server Error'
            });
        }
    }
);

// ============================================================
// GET USER'S MOCK INTERVIEWS
// GET /api/mock-interview/user/all
// ============================================================

router.get('/user/all', authenticateToken, async (req, res) => {
    try {
        const interviews = await MockInterview.find({
            userId: req.user._id
        }).sort({ createdAt: -1 });

        return res.json(interviews);
    } catch (error) {
        console.error('Error fetching interviews:', error);

        return res.status(500).json({
            error: 'Internal Server Error'
        });
    }
});

// ============================================================
// GET SINGLE INTERVIEW
// GET /api/mock-interview/:mockId
// ============================================================

router.get('/:mockId', authenticateToken, async (req, res) => {
    try {
        const { mockId } = req.params;

        if (!isValidObjectId(mockId)) {
            return res.status(400).json({
                error: 'Invalid interview ID'
            });
        }

        const interview = await MockInterview.findOne({
            _id: mockId,
            userId: req.user._id
        });

        if (!interview) {
            return res.status(404).json({
                error: 'Interview not found'
            });
        }

        const cp = interview.candidateProfile || {};

        const isSparseProfile =
            !cp.summary &&
            (!Array.isArray(cp.education) || cp.education.length === 0) &&
            (!Array.isArray(cp.projects) || cp.projects.length === 0) &&
            (!Array.isArray(cp.workExperience) ||
                cp.workExperience.length === 0);

        if (isSparseProfile) {
            const contextText = String(
                interview.resumeContext || ''
            );

            const contextLines = contextText
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(
                    (line) => line && !line.startsWith('---')
                );

            const inferredSummary = contextLines
                .slice(0, 3)
                .join(' ')
                .slice(0, 500);

            const inferredEducation = contextLines
                .filter((line) =>
                    /(b\.tech|btech|m\.tech|mtech|bachelor|master|university|college|cgpa|gpa)/i.test(line)
                )
                .slice(0, 4);

            const inferredProjects = contextLines
                .filter((line) => /project/i.test(line))
                .slice(0, 3)
                .map((line) => ({
                    title: line.slice(0, 80),
                    description: line,
                    technologies: []
                }));

            const inferredExperience = contextLines
                .filter((line) =>
                    /(experience|intern|developer|engineer|worked)/i.test(line)
                )
                .slice(0, 3)
                .map((line) => ({
                    company: '',
                    role: line.slice(0, 100),
                    duration: '',
                    highlights: []
                }));

            const inferredSkills = String(
                interview.skills || ''
            )
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean);

            interview.candidateProfile = {
                summary:
                    cp.summary ||
                    inferredSummary ||
                    `${interview.degree} candidate with skills in ${interview.skills}.`,

                education:
                    Array.isArray(cp.education) && cp.education.length > 0
                        ? cp.education
                        : inferredEducation,

                skills:
                    Array.isArray(cp.skills) && cp.skills.length > 0
                        ? cp.skills
                        : inferredSkills,

                projects:
                    Array.isArray(cp.projects) && cp.projects.length > 0
                        ? cp.projects
                        : inferredProjects,

                workExperience:
                    Array.isArray(cp.workExperience) &&
                    cp.workExperience.length > 0
                        ? cp.workExperience
                        : inferredExperience,

                certifications: Array.isArray(cp.certifications)
                    ? cp.certifications
                    : []
            };
        }

        return res.json(interview);
    } catch (error) {
        console.error('Error fetching interview:', error);

        return res.status(500).json({
            error: 'Internal Server Error'
        });
    }
});

// ============================================================
// UPDATE INTERVIEW
// PUT /api/mock-interview/:mockId
// ============================================================

router.put('/:mockId', authenticateToken, async (req, res) => {
    try {
        const { mockId } = req.params;

        if (!isValidObjectId(mockId)) {
            return res.status(400).json({
                error: 'Invalid interview ID'
            });
        }

        const {
            mockInterviewResult,
            status,
            overallFeedback
        } = req.body;

        const updateData = {};

        if (mockInterviewResult !== undefined) {
            updateData.mockInterviewResult = mockInterviewResult;
        }

        if (status !== undefined) {
            updateData.status = status;
        }

        if (overallFeedback !== undefined) {
            updateData.overallFeedback = overallFeedback;
        }

        if (status === 'completed') {
            updateData.endAt = new Date();
        }

        const updatedInterview = await MockInterview.findOneAndUpdate(
            {
                _id: mockId,
                userId: req.user._id
            },
            updateData,
            {
                new: true,
                runValidators: true
            }
        );

        if (!updatedInterview) {
            return res.status(404).json({
                error: 'Interview not found'
            });
        }

        return res.json(updatedInterview);
    } catch (error) {
        console.error('Error updating interview:', error);

        return res.status(500).json({
            error: 'Internal Server Error'
        });
    }
});

// ============================================================
// END INTERVIEW AND GENERATE FEEDBACK
// POST /api/mock-interview/:mockId/end
// ============================================================

router.post('/:mockId/end', authenticateToken, async (req, res) => {
    try {
        const { mockId } = req.params;
        const { transcript, behaviorAnalysis } = req.body;

        if (!isValidObjectId(mockId)) {
            return res.status(400).json({
                error: 'Invalid interview ID'
            });
        }

        if (
            !Array.isArray(transcript) &&
            typeof transcript !== 'string'
        ) {
            return res.status(400).json({
                error: 'A valid interview transcript is required.'
            });
        }

        const interview = await MockInterview.findOne({
            _id: mockId,
            userId: req.user._id
        });

        if (!interview) {
            return res.status(404).json({
                error: 'Interview not found'
            });
        }

        if (
            !Array.isArray(interview.mockInterviewResult) ||
            interview.mockInterviewResult.length === 0
        ) {
            return res.status(400).json({
                error: 'No interview questions were found.'
            });
        }

        if (behaviorAnalysis !== undefined) {
            interview.behaviorAnalysis = behaviorAnalysis;
        }

        // Generate overall and per-question feedback.
        const aiFeedback = await generateInterviewFeedback(
            interview,
            transcript
        );

        if (
            !aiFeedback ||
            typeof aiFeedback !== 'object' ||
            !Array.isArray(aiFeedback.feedback)
        ) {
            console.error(
                '[MockInterview] Invalid feedback response from Gemini.'
            );

            return res.status(502).json({
                error: 'Unable to generate valid interview feedback. Please try again.'
            });
        }

        // Save overall feedback.
        interview.status = 'completed';
        interview.endAt = new Date();

        interview.overallFeedback = {
            score: aiFeedback.score ?? 0,
            summary: aiFeedback.overallSummary || '',
            improvements: aiFeedback.improvements || [],
            strengths: aiFeedback.strengths || [],
            weaknesses: aiFeedback.weaknesses || [],

            communicationScore: aiFeedback.communicationScore ?? 0,
            technicalScore: aiFeedback.technicalScore ?? 0,
            problemSolvingScore: aiFeedback.problemSolvingScore ?? 0,
            confidenceScore: aiFeedback.confidenceScore ?? 0,
            starMethodAdherence: aiFeedback.starMethodAdherence ?? 0,

            skillGaps: aiFeedback.skillGaps || [],
            overallRecommendations:
                aiFeedback.overallRecommendations || [],

            interviewReadiness:
                aiFeedback.interviewReadiness ||
                'Needs More Practice',

            nextSteps: aiFeedback.nextSteps || []
        };

        // Match feedback by the original question order.
        // Gemini's prompt must require the same question order.
        interview.mockInterviewResult =
            interview.mockInterviewResult.map((originalQ, index) => {
                const matchingFeedback = aiFeedback.feedback[index];

                if (!matchingFeedback) {
                    return originalQ;
                }

                const questionData =
                    typeof originalQ.toObject === 'function'
                        ? originalQ.toObject()
                        : originalQ;

                return {
                    ...questionData,

                    userAns: matchingFeedback.userAnswer || '',
                    feedback: matchingFeedback.feedback || '',
                    rating: matchingFeedback.rating ?? 0,

                    questionStrengths:
                        matchingFeedback.strengths || [],

                    questionImprovements:
                        matchingFeedback.improvements || [],

                    idealApproach:
                        matchingFeedback.idealApproach || '',

                    rewrittenAnswer:
                        matchingFeedback.rewrittenAnswer || ''
                };
            });

        await interview.save();

        console.log(
            `[MockInterview] Interview ${mockId} completed and feedback saved.`
        );

        return res.json(interview);
    } catch (error) {
        console.error('Error ending interview:', error);

        return res.status(500).json({
            error: 'Internal Server Error'
        });
    }
});

// ============================================================
// DELETE MOCK INTERVIEW
// DELETE /api/mock-interview/:mockId
// ============================================================

router.delete('/:mockId', authenticateToken, async (req, res) => {
    try {
        const { mockId } = req.params;

        if (!isValidObjectId(mockId)) {
            return res.status(400).json({
                error: 'Invalid interview ID'
            });
        }

        const deletedInterview = await MockInterview.findOneAndDelete({
            _id: mockId,
            userId: req.user._id
        });

        if (!deletedInterview) {
            return res.status(404).json({
                error: 'Interview not found or unauthorized'
            });
        }

        return res.json({
            message: 'Interview deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting interview:', error);

        return res.status(500).json({
            error: 'Internal Server Error'
        });
    }
});

module.exports = router;
