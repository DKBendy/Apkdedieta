import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-3.5-flash-lite';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_UNITS = new Set(['g', 'ml', 'un']);
const VALID_CONFIDENCE = new Set(['high', 'medium', 'low']);

const MEAL_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    clarifyingQuestion: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          canonicalQuery: { type: 'string' },
          quantity: { type: 'number' },
          unit: { type: 'string', enum: ['g', 'ml', 'un'] },
          calories: { type: 'number' },
          protein: { type: 'number' },
          carbs: { type: 'number' },
          fat: { type: 'number' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          portionNote: { type: 'string' },
        },
        required: [
          'name',
          'canonicalQuery',
          'quantity',
          'unit',
          'calories',
          'protein',
          'carbs',
          'fat',
          'confidence',
        ],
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
  canonicalQuery: string;
  quantity: number;
  unit: 'g' | 'ml' | 'un';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence: 'high' | 'medium' | 'low';
  portionNote?: string;
}

interface MealAnalysisPayload {
  summary?: string;
  clarifyingQuestion?: string;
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
    clarifyingQuestion?: unknown;
    items?: Array<Record<string, unknown>>;
  };

  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
  const items: ParsedMealItem[] = rawItems
    .slice(0, 20)
    .map((entry): ParsedMealItem | null => {
      const name = String(entry?.name || '').trim().slice(0, 120);
      if (!name) return null;
      const canonicalQuery = String(entry?.canonicalQuery || name).trim().slice(0, 120);
      const rawUnit = String(entry?.unit || 'g').toLowerCase();
      const unit: 'g' | 'ml' | 'un' = VALID_UNITS.has(rawUnit)
        ? (rawUnit as 'g' | 'ml' | 'un')
        : 'g';
      const quantity =
        Math.round(clampFinite(entry?.quantity, unit === 'un' ? 1 : 100, 0.25, 3000) * 10) / 10;
      const calories = Math.round(clampFinite(entry?.calories, 0, 0, 8000));
      const protein = Math.round(clampFinite(entry?.protein, 0, 0, 500) * 10) / 10;
      const carbs = Math.round(clampFinite(entry?.carbs, 0, 0, 800) * 10) / 10;
      const fat = Math.round(clampFinite(entry?.fat, 0, 0, 500) * 10) / 10;
      const rawConf = String(entry?.confidence || 'medium').toLowerCase();
      const confidence: 'high' | 'medium' | 'low' = VALID_CONFIDENCE.has(rawConf)
        ? (rawConf as 'high' | 'medium' | 'low')
        : 'medium';
      const portionNote =
        typeof entry?.portionNote === 'string' && entry.portionNote.trim()
          ? entry.portionNote.trim().slice(0, 110)
          : undefined;

      return {
        name,
        canonicalQuery,
        quantity,
        unit,
        calories,
        protein,
        carbs,
        fat,
        confidence,
        portionNote,
      };
    })
    .filter((item): item is ParsedMealItem => Boolean(item));

  const rawQuestion =
    typeof parsed?.clarifyingQuestion === 'string' ? parsed.clarifyingQuestion.trim() : '';

  return {
    summary: typeof parsed?.summary === 'string' ? parsed.summary.trim().slice(0, 220) : undefined,
    clarifyingQuestion: rawQuestion ? rawQuestion.slice(0, 220) : undefined,
    items,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.use('/api/meals/analyze', (_req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Accept');
    next();
  });

  app.options('/api/meals/analyze', (_req, res) => {
    return res.sendStatus(204);
  });

  app.post('/api/meals/analyze', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        text?: unknown;
        imageBase64?: unknown;
        mimeType?: unknown;
        mealHint?: unknown;
        clarificationAnswer?: unknown;
        learnedHints?: unknown;
      };

      const textInput = typeof body.text === 'string' ? body.text.trim().slice(0, 1000) : '';
      const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const requestedMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const mealHint = typeof body.mealHint === 'string' ? body.mealHint.trim().slice(0, 60) : '';
      const clarificationAnswer =
        typeof body.clarificationAnswer === 'string'
          ? body.clarificationAnswer.trim().slice(0, 400)
          : '';
      const learnedHints = Array.isArray(body.learnedHints)
        ? body.learnedHints
            .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
            .slice(0, 12)
        : [];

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
          : 'Analise visualmente os alimentos presentes na foto do prato ou bebida usando referências de porção da imagem.',
        clarificationAnswer
          ? `Esclarecimento adicional do usuário (use para ajustar quantidades/preparo/proteína): "${clarificationAnswer}".`
          : '',
        learnedHints.length > 0
          ? `Preferências anteriores aprendidas deste usuário: ${learnedHints.join('; ')}.`
          : '',
        'Retorne os alimentos individuais identificados com nome claro em português, canonicalQuery genérico para busca na tabela TACO brasileira (ex: "arroz branco cozido", "peito de frango grelhado", "feijao carioca cozido", "ovo cozido"), quantidade estimada (quantity), unidade ("g", "ml" ou "un"), confiança ("high", "medium" ou "low"), referência de porção (portionNote) e macros estimados para aquela quantidade.',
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

      const systemInstruction = [
        'Você é um nutricionista brasileiro especialista na tabela TACO/TBCA.',
        'REGRAS OBRIGATÓRIAS:',
        '1. Separe a refeição em itens individuais claros em português. Informe também canonicalQuery simples compatível com a TACO (use "un" para ovos, pães franceses, fatias de pão de forma, frutas inteiras como banana/maçã; use "g" para carnes, arroz, feijão, legumes, tubérculos, queijos; use "ml" para bebidas, leite, café, sucos, azeite).',
        '2. REFERÊNCIA VISUAL DE PORÇÃO (em fotos): ancore o peso/volume em objetos e frações visíveis na foto (tamanho do prato raso/fundo, fração 1/4 ou 1/2 do prato, colheres de sopa, conchas, copo 200 ml, fatias) e registre isso em portionNote (ex.: "1/4 do prato (~100g)").',
        '3. REGRA CONSERVADORA DE PROTEÍNA: quando a quantidade, corte ou preparo da fonte proteica estiver ambíguo ou escondido, assuma uma porção MENOR e conservadora de proteína (ex.: 80–100g de carne cozida ou 1 ovo em vez de superestimar 180–200g), salvo se o usuário informou explicitamente o peso/quantidade ou se estiver claramente visível. Marque proteínas incertas com confidence: "low".',
        '4. PERGUNTA DE ESCLARECIMENTO (clarifyingQuestion): deixe vazio ("") na maioria dos casos. Só preencha com UMA pergunta curta e prática se houver grande incerteza que altere bastante as calorias ou proteínas (ex.: óleo de preparo, tipo de recheio/molho, tamanho do bife/copo).',
        '5. Responda exclusivamente em JSON válido seguindo o schema.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: interactionInput,
        store: false,
        generation_config: {
          thinking_level: rawImage ? 'low' : 'minimal',
        },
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
