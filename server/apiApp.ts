import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const MAX_PDF_BASE64_LENGTH = 21_000_000; // ~15 MB raw PDF
const DEFAULT_GEMINI_MODEL = 'gemini-helium';

const generateFlashcardsSchema = z.object({
  topic: z.string().trim().min(2).max(160),
  notes: z.string().trim().max(12000).optional().default(''),
  courseName: z.string().trim().max(120).optional().default(''),
  count: z.number().int().min(3).max(12).optional().default(6),
  difficulty: z.enum(['Foundations', 'Intermediate', 'Exam Prep']).optional().default('Intermediate'),
  pdfBase64: z.string().max(MAX_PDF_BASE64_LENGTH).optional(),
  pdfName: z.string().trim().max(180).optional(),
});

const studyAskSchema = z.object({
  question: z.string().trim().min(1).max(2000),
  noteTitle: z.string().trim().max(160).optional().default(''),
  noteContext: z.string().trim().max(12000).optional().default(''),
  courseName: z.string().trim().max(120).optional().default(''),
  pdfBase64: z.string().max(MAX_PDF_BASE64_LENGTH).optional(),
  pdfName: z.string().trim().max(180).optional(),
  mode: z.enum(['chat', 'summary', 'notes', 'quiz']).optional().default('chat'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(4000),
      }),
    )
    .max(10)
    .optional()
    .default([]),
});

const flashcardItemSchema = z.object({
  front: z.string().min(1).max(360),
  back: z.string().min(1).max(800),
  hint: z.string().max(240).optional(),
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

function sendGeminiError(res: express.Response, err: unknown, label: string) {
  const message = err instanceof Error ? err.message : `Unexpected server error during ${label}.`;
  console.error(`${label} failed:`, message);

  if (
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('GEMINI_API_KEY')
  ) {
    res.status(503).json({
      error: 'Gemini API key is unavailable or invalid. Please check your GEMINI_API_KEY environment variable.',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    res.status(429).json({
      error: 'Rate limit reached. Please wait a moment and try again.',
    });
    return;
  }
  res.status(500).json({ error: `${label} failed: ${message}` });
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.post('/api/study/ask', async (req, res) => {
    const parsed = studyAskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid study request. Make sure your question is clear and your PDF is under 15 MB.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const { question, noteTitle, noteContext, courseName, pdfBase64, pdfName, mode, history } = parsed.data;

    try {
      const ai = getGeminiClient();

      const modeInstruction =
        mode === 'notes'
          ? 'Write clean, well-organized study notes using concise plain-text headings and bullet points ("- ") that a student can save directly into their class notes.'
          : mode === 'summary'
            ? 'Give a clear, high-level summary of the core concepts, main arguments, and key takeaways in short readable paragraphs and bullets.'
            : mode === 'quiz'
              ? 'Create 4 focused practice questions with short hidden-style answers separated below a "Answers:" section so the student can test themselves.'
              : 'Answer the student clearly and accurately, referencing specific parts of the uploaded PDF or class note when present. Keep the explanation friendly, structured, and easy to study from.';

      const contextBlocks: string[] = [];
      if (courseName) contextBlocks.push(`Course: ${courseName}`);
      if (pdfName) contextBlocks.push(`Uploaded PDF: ${pdfName}`);
      if (noteTitle || noteContext) {
        contextBlocks.push(
          `Current Class Note${noteTitle ? ` (${noteTitle})` : ''}:\n"""\n${noteContext || '(empty)'}\n"""`,
        );
      }
      if (history.length > 0) {
        const transcript = history
          .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
          .join('\n\n');
        contextBlocks.push(`Previous study conversation:\n${transcript}`);
      }
      contextBlocks.push(`Student request:\n${question}`);

      const promptText = contextBlocks.join('\n\n');

      const input = pdfBase64
        ? [
            {
              type: 'document' as const,
              mime_type: 'application/pdf',
              data: pdfBase64,
            },
            {
              type: 'text' as const,
              text: promptText,
            },
          ]
        : promptText;

      const interaction = await ai.interactions.create({
        model: getGeminiModel(),
        input,
        system_instruction: `You are a supportive, crystal-clear university study tutor inside Meridian. ${modeInstruction} Avoid emojis and avoid raw LaTeX backslashes when plain symbols work clearly.`,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const answer = interaction.output_text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try asking again.' });
        return;
      }

      res.json({ answer });
    } catch (err: unknown) {
      sendGeminiError(res, err, 'Study session request');
    }
  });

  app.post('/api/flashcards/generate', async (req, res) => {
    const parsed = generateFlashcardsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid flashcard request. Please provide a clear topic and ensure any PDF is under 15 MB.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const { topic, notes, courseName, count, difficulty, pdfBase64, pdfName } = parsed.data;

    try {
      const ai = getGeminiClient();

      const promptParts = [
        `Create exactly ${count} high-retention study flashcards for a university student.`,
        courseName ? `Course: ${courseName}` : '',
        `Topic: ${topic}`,
        `Difficulty level: ${difficulty}`,
        pdfBase64
          ? `An attached PDF document${pdfName ? ` (${pdfName})` : ''} is included. Base the flashcards directly on the key concepts, definitions, and takeaways in the PDF.`
          : '',
        notes
          ? `Also incorporate these class notes:\n"""\n${notes}\n"""`
          : !pdfBase64
            ? `Cover the essential definitions, mechanisms, formulas, and exam-ready applications for this topic.`
            : '',
        `Keep each question concise and specific on the front, each answer crystal clear on the back, and include a brief helpful memory cue in hint.`,
      ].filter(Boolean);

      const promptText = promptParts.join('\n\n');
      const input = pdfBase64
        ? [
            {
              type: 'document' as const,
              mime_type: 'application/pdf',
              data: pdfBase64,
            },
            {
              type: 'text' as const,
              text: promptText,
            },
          ]
        : promptText;

      const interaction = await ai.interactions.create({
        model: getGeminiModel(),
        input,
        system_instruction:
          'You are a scholarly academic tutor creating clear, accurate, concise study flashcards. Return strictly valid JSON matching the requested schema. Avoid filler, emojis, and markdown fences.',
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                front: {
                  type: 'string',
                  description: 'Concise study prompt or question for the front of the flashcard.',
                },
                back: {
                  type: 'string',
                  description: 'Clear, accurate answer or explanation for the back of the flashcard.',
                },
                hint: {
                  type: 'string',
                  description: 'Optional brief cue or mnemonic to trigger recall.',
                },
              },
              required: ['front', 'back'],
            },
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The flashcard generator returned an empty response. Please try again.' });
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Could not parse generated flashcards. Please try again.' });
        return;
      }

      const cardsResult = z.array(flashcardItemSchema).min(1).max(12).safeParse(parsedJson);
      if (!cardsResult.success) {
        res.status(502).json({ error: 'Generated flashcards did not match the expected structure.' });
        return;
      }

      res.json({
        cards: cardsResult.data.map((card) => ({
          front: card.front.trim(),
          back: card.back.trim(),
          hint: (card.hint ?? '').trim(),
        })),
      });
    } catch (err: unknown) {
      sendGeminiError(res, err, 'Flashcard generation');
    }
  });

  return app;
}
