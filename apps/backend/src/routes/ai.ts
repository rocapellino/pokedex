import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import { generateDiagram, generateMockup, generateImage } from '../services/ai.js';
import { aiRateLimiter, aiRateLimiterStandard, aiDailyQuotaLimiter } from '../middleware/rate-limiter.js';
import { verifyAIKey } from '../middleware/auth.js';
import { asyncHandler } from '../utils/async-handler.js';

export const aiRouter = express.Router();

const promptField = z
  .string({ error: 'El campo prompt es requerido y debe ser texto' })
  .trim()
  .min(1, 'El campo prompt es requerido y debe ser texto')
  .transform((value) => value.slice(0, 1000));

const diagramBodySchema = z.object({
  prompt: promptField,
  diagram_type: z.string().trim().max(64).optional(),
});

const mockBodySchema = z.object({
  prompt: promptField,
  framework: z.string().trim().max(64).optional(),
});

const ALLOWED_ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4'] as const;

const imageBodySchema = z.object({
  prompt: promptField,
  aspect_ratio: z
    .enum(ALLOWED_ASPECT_RATIOS, {
      error: `aspect_ratio inválido. Valores permitidos: ${ALLOWED_ASPECT_RATIOS.join(', ')}`,
    })
    .optional()
    .default('1:1'),
});

// ---------------------------------------------------------------------------
// Google AI Studio (Gemini) Endpoints con Rate Limit Minuto, Cuota Diaria y Auth
// ---------------------------------------------------------------------------
aiRouter.post(
  '/api/v1/ai/diagram',
  aiRateLimiterStandard,
  aiRateLimiter,
  aiDailyQuotaLimiter,
  verifyAIKey,
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = diagramBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload de diagrama inválido' });
    }
    const result = await generateDiagram(parsed.data.prompt, parsed.data.diagram_type);
    res.json(result);
  }),
);

aiRouter.post(
  '/api/v1/ai/mock',
  aiRateLimiterStandard,
  aiRateLimiter,
  aiDailyQuotaLimiter,
  verifyAIKey,
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = mockBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload de mockup inválido' });
    }
    const result = await generateMockup(parsed.data.prompt, parsed.data.framework);
    res.json(result);
  }),
);

aiRouter.post(
  '/api/v1/ai/image',
  aiRateLimiterStandard,
  aiRateLimiter,
  aiDailyQuotaLimiter,
  verifyAIKey,
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = imageBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload de imagen inválido' });
    }
    const result = await generateImage(parsed.data.prompt, parsed.data.aspect_ratio);
    res.json(result);
  }),
);
