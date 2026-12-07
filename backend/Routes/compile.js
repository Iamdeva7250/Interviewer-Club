const express = require('express');
const router = express.Router();
const axios = require('axios');
const { checkFeatureEnabled } = require('../middlewares/featureAuth');

const PISTON_API = (
  process.env.PISTON_API_URL || 'http://127.0.0.1:2000/api/v2/execute'
).trim();

async function executeWithJudge0(source_code, languageId, stdin) {
  const customJudge0Url = process.env.JUDGE0_API_URL?.trim();
  const rapidApiKey = process.env.RAPIDAPI_KEY?.trim();

  if (!customJudge0Url && !rapidApiKey) {
    return null;
  }

  const baseUrl = (
    customJudge0Url ||
    `https://${process.env.JUDGE0_RAPIDAPI_HOST?.trim() || 'judge0-ce.p.rapidapi.com'}`
  ).replace(/\/$/, '');

  const headers = { 'Content-Type': 'application/json' };
  if (customJudge0Url) {
    if (process.env.JUDGE0_API_KEY?.trim()) {
      headers['X-Auth-Token'] = process.env.JUDGE0_API_KEY.trim();
    }
  } else {
    headers['X-RapidAPI-Key'] = rapidApiKey;
    headers['X-RapidAPI-Host'] =
      process.env.JUDGE0_RAPIDAPI_HOST?.trim() || 'judge0-ce.p.rapidapi.com';
  }

  const response = await axios.post(
    `${baseUrl}/submissions?base64_encoded=false&wait=true`,
    {
      source_code,
      language_id: Number(languageId),
      stdin,
    },
    { headers, timeout: 15000 }
  );

  const data = response.data || {};
  return {
    stdout: data.stdout || '',
    stderr: data.stderr || '',
    compile_output: data.compile_output || '',
    output: data.stdout || data.stderr || data.compile_output || '',
    status: data.status || { id: 3, description: 'Accepted' },
    time: data.time != null ? String(data.time) : null,
    memory: data.memory != null ? data.memory : null,
  };
}

const languageMap = {
  62: {
    language: 'java',
    version: '15.0.2',
    fileName: 'Main.java'
  },

  71: {
    language: 'python',
    version: '3.12.0',
    fileName: 'main.py'
  },
63: {
    language: 'javascript',
    version: '20.11.1',
    fileName: 'main.js'
},

54: {
    language: 'c++',
    version: '10.2.0',
    fileName: 'main.cpp'
}
};

router.post(
  '/',
  checkFeatureEnabled('code_execution'),
  async (req, res) => {
    const {
      source_code,
      language_id,
      stdin = ''
    } = req.body;

    if (
      typeof source_code !== 'string' ||
      !source_code.trim()
    ) {
      return res.status(400).json({
        message: 'source_code must be a non-empty string'
      });
    }

    const runtime = languageMap[Number(language_id)];

    if (!runtime) {
      return res.status(400).json({
        message: `Unsupported language_id: ${language_id}`
      });
    }

    if (typeof stdin !== 'string') {
      return res.status(400).json({
        message: 'stdin must be a string'
      });
    }

    console.log(
      `Executing ${runtime.language} ${runtime.version}. Code length: ${source_code.length}`
    );

    try {
      const response = await axios.post(
        PISTON_API,
        {
          language: runtime.language,
          version: runtime.version,

          files: [
            {
              name: runtime.fileName,
              content: source_code
            }
          ],

          stdin,

          compile_timeout: 3000,
          run_timeout: 3000,
        },
        {
          timeout: 10000,

          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      const result = response.data || {};

      const compile = result.compile || {};
      const run = result.run || {};

      const compilationFailed =
        compile.code !== undefined &&
        compile.code !== 0;

      const executionFailed =
        !compilationFailed &&
        (run.code !== 0 || run.signal);

      let statusId = 3;
      let statusDescription = 'Accepted';

      if (compilationFailed) {
        statusId = 6;
        statusDescription = 'Compilation Error';
      } else if (executionFailed) {
        statusId = 11;
        statusDescription = 'Runtime Error';
      }

      return res.json({
        stdout: run.stdout || '',
        stderr: run.stderr || '',

        compile_output:
          compile.stderr ||
          compile.output ||
          '',

        output:
          run.output ||
          '',

        status: {
          id: statusId,
          description: statusDescription
        },

        time:
          run.cpu_time != null
            ? String(run.cpu_time)
            : null,

        memory:
          run.memory != null
            ? run.memory
            : null
      });

    } catch (error) {
      const errorCode = error.code || error.errors?.[0]?.code;
      const errorDetail =
        error.response?.data ||
        (error.errors?.length
          ? error.errors.map((e) => e.message || e.code).filter(Boolean).join('; ')
          : null) ||
        error.message ||
        error.name;

      console.error('Piston execution error:', errorCode || '', errorDetail);

      // Fall back to Judge0 if configured in .env when local Piston is unavailable.
      try {
        const judge0Result = await executeWithJudge0(source_code, language_id, stdin);
        if (judge0Result) {
          return res.json(judge0Result);
        }
      } catch (judge0Err) {
        console.error(
          'Judge0 fallback error:',
          judge0Err.response?.data || judge0Err.message
        );
      }

      if (errorCode === 'ECONNABORTED') {
        return res.status(504).json({
          code: 'EXECUTION_TIMEOUT',
          message: 'The execution service timed out.'
        });
      }

      if (
        errorCode === 'ECONNREFUSED' ||
        errorCode === 'ENOTFOUND' ||
        errorCode === 'ECONNRESET' ||
        errorCode === 'ETIMEDOUT' ||
        errorCode === 'EHOSTUNREACH'
      ) {
        return res.status(503).json({
          code: 'CODE_EXECUTION_NETWORK_ERROR',
          message:
            `Unable to connect to the Piston execution service at ${PISTON_API}. Start Piston or configure PISTON_API_URL / Judge0 in backend .env.`
        });
      }

      return res.status(502).json({
        code: 'CODE_EXECUTION_ERROR',
        message:
          error.response?.data?.message ||
          'Failed to execute code. Please try again.'
      });
    }
  }
);

module.exports = router;