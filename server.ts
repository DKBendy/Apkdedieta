import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_UNITS = new Set(['g', 'ml', 'un']);

const MEAL_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          quantity: { type: 'number' },
          unit: { type: 'string', enum: ['g', 'ml', 'un'] },
          calories: { type: 'number' },
          protein: { type: 'number' },
          carbs: { type: 'number' },
          fat: { type: 'number' },
        },
        required: ['name', 'quantity', 'unit', 'calories', 'protein', 'carbs', 'fat'],
      },
    },
  },
  required: ['items'],
};

function createGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function stripBase64Header(raw: string): { base64: string; detectedMime?: string } {
  const trimmed = raw.trim();
  const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s.exec(trimmed);
  if (match) {
    return {
      detectedMime: match[1].toLowerCase(),
      base64: match[2].replace(/\s+/g, ''),
    };
  }
  return { base64: trimmed.replace(/\s+/g, '') };
}

interface ParsedMealItem {
  name: string;
  quantity: number;
  unit: 'g' | 'ml' | 'un';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface MealAnalysisPayload {
  summary?: string;
  items: ParsedMealItem[];
}

function normalizeModelPayload(rawText: string): MealAnalysisPayload {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as {
    summary?: unknown;
    items?: Array<Record<string, unknown>>;
  };

  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
  const items: ParsedMealItem[] = rawItems
    .slice(0, 20)
    .map((entry): ParsedMealItem | null => {
      const name = String(entry?.name || '').trim().slice(0, 120);
      if (!name) return null;
      const rawUnit = String(entry?.unit || 'g').toLowerCase();
      const unit: 'g' | 'ml' | 'un' = VALID_UNITS.has(rawUnit)
        ? (rawUnit as 'g' | 'ml' | 'un')
        : 'g';
      const quantity = Math.round(clampFinite(entry?.quantity, unit === 'un' ? 1 : 100, 0.25, 3000) * 10) / 10;
      const calories = Math.round(clampFinite(entry?.calories, 0, 0, 8000));
      const protein = Math.round(clampFinite(entry?.protein, 0, 0, 500) * 10) / 10;
      const carbs = Math.round(clampFinite(entry?.carbs, 0, 0, 800) * 10) / 10;
      const fat = Math.round(clampFinite(entry?.fat, 0, 0, 500) * 10) / 10;

      return {
        name,
        quantity,
        unit,
        calories,
        protein,
        carbs,
        fat,
      };
    })
    .filter((item): item is ParsedMealItem => Boolean(item));

  return {
    summary: typeof parsed?.summary === 'string' ? parsed.summary.trim().slice(0, 220) : undefined,
    items,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/meals/analyze', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        text?: unknown;
        imageBase64?: unknown;
        mimeType?: unknown;
        mealHint?: unknown;
      };

      const textInput = typeof body.text === 'string' ? body.text.trim().slice(0, 1000) : '';
      const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const requestedMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const mealHint = typeof body.mealHint === 'string' ? body.mealHint.trim().slice(0, 60) : '';

      if (!textInput && !rawImage) {
        return res.status(400).json({
          error: 'Descreva os alimentos da refeição ou envie uma foto para analisar.',
        });
      }

      const ai = createGenAIClient();
      if (!ai) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY não configurada no servidor para análise inteligente de refeições.',
          code: 'MISSING_API_KEY',
        });
      }

      const contentBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
      > = [];

      if (rawImage) {
        const { base64, detectedMime } = stripBase64Header(rawImage);
        if (!base64 || base64.length > 8_500_000) {
          return res.status(400).json({
            error: 'Imagem inválida ou muito grande. Tente uma foto menor.',
          });
        }
        const finalMime = detectedMime || requestedMime || 'image/jpeg';
        if (!ALLOWED_IMAGE_MIME_TYPES.has(finalMime)) {
          return res.status(400).json({
            error: 'Formato de imagem não suportado. Use JPG, PNG ou WEBP.',
          });
        }
        contentBlocks.push({
          type: 'image',
          mime_type: finalMime as 'image/jpeg' | 'image/png' | 'image/webp',
          data: base64,
        });
      }

      const promptParts = [
        mealHint ? `Refeição informada pelo usuário: ${mealHint}.` : '',
        textInput
          ? `Descrição em português do usuário: "${textInput}".`
          : 'Analise visualmente os alimentos presentes na foto do prato ou bebida.',
        'Retorne os alimentos individuais estimados com base na tabela TACO/TBCA brasileira, informando nome claro em português, quantidade realista (quantity), unidade ("g", "ml" ou "un") e macros TOTAIS para aquela quantidade (calories, protein, carbs, fat).',
      ].filter(Boolean);

      contentBlocks.push({
        type: 'text',
        text: promptParts.join('\n'),
      });

      const firstBlock = contentBlocks[0];
      const interactionInput =
        contentBlocks.length === 1 && firstBlock.type === 'text'
          ? firstBlock.text
          : contentBlocks;

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          'Você é um nutricionista brasileiro especialista na tabela TACO/TBCA. Separe refeições descritas em texto ou mostradas em foto em itens individuais práticos. Responda exclusivamente em JSON válido seguindo o schema solicitado, com calorias (kcal) e macronutrientes em gramas correspondentes à quantidade informada de cada item.',
        input: interactionInput,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: MEAL_RESPONSE_SCHEMA,
        },
      });

      const rawOutput = interaction.output_text;
      if (!rawOutput) {
        return res.status(502).json({
          error: 'O modelo não retornou resposta estruturada para esta refeição.',
        });
      }

      const normalized = normalizeModelPayload(rawOutput);
      if (normalized.items.length === 0) {
        return res.status(422).json({
          error: 'Não foi possível identificar alimentos claros na descrição ou foto. Tente detalhar um pouco mais.',
        });
      }

      return res.json(normalized);
    } catch (err) {
      console.error('Erro em /api/meals/analyze:', err);
      const message =
        err instanceof Error ? err.message : 'Erro interno ao analisar refeição com IA.';
      return res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NutriFlow server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Falha fatal ao iniciar servidor NutriFlow:', err);
  process.exit(1);
});
