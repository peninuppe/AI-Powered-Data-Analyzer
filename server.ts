import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { runFullWorkflowAnalysis } from './src/engine/workflowEngine.ts';
import { parseCsvDataset } from './src/engine/csvParser.ts';
import { executeReproducibleCleaning } from './src/engine/cleaningEngine.ts';
import { safeParseJson } from './src/utils/jsonUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.resolve(__dirname, 'dist');
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(DIST_DIR, 'index.html')));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'customer-feedback-analyzer-api' });
  });

  // Core deterministic workflow reconstruction & statistical engine endpoint
  app.post('/api/analyze', (req, res) => {
    try {
      const {
        sourceCode,
        sourceFileName,
        rawCsv,
        rawFileName,
        cleanedCsv,
        cleanedFileName,
      } = req.body ?? {};

      if (typeof sourceCode !== 'string' || typeof sourceFileName !== 'string') {
        res.status(400).json({ error: 'Source code file content and filename are required.' });
        return;
      }
      if (typeof rawCsv !== 'string' || typeof rawFileName !== 'string') {
        res.status(400).json({ error: 'Raw CSV file content and filename are required.' });
        return;
      }
      if (typeof cleanedCsv !== 'string' || typeof cleanedFileName !== 'string') {
        res.status(400).json({ error: 'Cleaned CSV file content and filename are required.' });
        return;
      }

      const report = runFullWorkflowAnalysis({
        sourceCode,
        sourceFileName,
        rawCsv,
        rawFileName,
        cleanedCsv,
        cleanedFileName,
      });

      res.json(report);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze uploaded files.';
      res.status(400).json({ error: message });
    }
  });

  // Reproducible cleaning execution on raw or newly uploaded compatible CSV
  app.post('/api/reproduce-cleaning', (req, res) => {
    try {
      const {
        targetRawCsv,
        targetFileName,
        sourceCode,
        sourceFileName,
        referenceRawCsv,
        referenceRawFileName,
        referenceCleanedCsv,
        referenceCleanedFileName,
      } = req.body ?? {};

      if (typeof targetRawCsv !== 'string' || typeof targetFileName !== 'string') {
        res.status(400).json({ error: 'Target raw CSV content and filename are required.' });
        return;
      }

      const baseReport = runFullWorkflowAnalysis({
        sourceCode,
        sourceFileName,
        rawCsv: referenceRawCsv,
        rawFileName: referenceRawFileName,
        cleanedCsv: referenceCleanedCsv,
        cleanedFileName: referenceCleanedFileName,
      });

      const targetParsed = parseCsvDataset(targetRawCsv, targetFileName);
      const isSameAsReference = targetRawCsv.trim() === String(referenceRawCsv).trim();

      const reproduced = executeReproducibleCleaning(
        targetParsed,
        baseReport.cleaningComparison,
        baseReport.codeAnalysis,
        isSameAsReference ? baseReport.cleanedDataset : undefined
      );

      res.json(reproduced);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reproduce cleaning pipeline.';
      res.status(400).json({ error: message });
    }
  });

  // Optional Server-Side Gemini API Deep Code & Workflow Audit
  app.post('/api/ai-inspect', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to enable AI Deep Code Audit.',
      });
      return;
    }

    try {
      const { sourceCode, sourceFileName, summaryContext } = req.body ?? {};
      if (typeof sourceCode !== 'string' || !sourceCode.trim()) {
        res.status(400).json({ error: 'Source code is required for AI Deep Code Audit.' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const trimmedCode = sourceCode.slice(0, 12000);
      const prompt = `Inspect the following uploaded data analysis source code ("${String(sourceFileName || 'script')}") and empirical dataset comparison summary.
Do NOT invent columns, calculations, or claims of statistical significance not supported by the provided evidence.

Empirical Summary:
${JSON.stringify(summaryContext ?? {}, null, 2)}

Source Code:
\`\`\`
${trimmedCode}
\`\`\`

Return a concise, strictly evidence-based structured JSON audit covering:
1. workflowSummary: 2-3 plain-language sentences summarizing the exact pipeline from raw input to analytical output.
2. cleaningVerificationNotes: 2-4 concrete observations verifying how the source code aligns with the empirical raw-vs-cleaned diff.
3. methodologicalStrengths: 2-4 factual strengths of the statistical/cleaning procedures present in the code.
4. potentialCaveats: 2-4 analytical limitations, edge cases, or assumptions (e.g., sample size, imputation bias, missing checks).
5. recommendedChecks: 2-3 specific follow-up validation checks an analyst should run on new datasets.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a rigorous senior statistician and data engineer auditing an uploaded analysis script and dataset summary. Report only facts supported by the provided code and numbers. Never fabricate metrics.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              workflowSummary: { type: Type.STRING },
              cleaningVerificationNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
              methodologicalStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              potentialCaveats: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedChecks: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'workflowSummary',
              'cleaningVerificationNotes',
              'methodologicalStrengths',
              'potentialCaveats',
              'recommendedChecks',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      const parsedResult = safeParseJson(rawText);
      if (!parsedResult.ok) {
        res.status(502).json({ error: parsedResult.error });
        return;
      }
      res.json(parsedResult.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI Deep Code Audit failed.';
      res.status(502).json({ error: message });
    }
  });

  // Always return JSON for unmatched API routes instead of SPA HTML
  app.all('/api/*', (req, res) => {
    res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
  });

  // Always return JSON for Express body-parser / payload / server errors on /api/*
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 400;
    const message = err instanceof Error ? err.message : 'Invalid JSON request payload.';
    res.status(status).json({ error: message });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Customer Feedback Analyzer server running on http://0.0.0.0:${PORT} (mode=${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Customer Feedback Analyzer server:', err);
  process.exit(1);
});
