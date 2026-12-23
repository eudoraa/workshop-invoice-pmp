import { extractSpoWithGemini } from '../lib/spoExtractor.js';
import { verifySupabaseRequestAuth } from '../lib/verifySupabaseAuth.js';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
}

/**
 * Vercel Serverless Function for POST /api/extract-spo.
 * Reads GEMINI_API_KEY exclusively from server environment variables.
 */
export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed. Gunakan POST.' });
  }

  const authCheck = await verifySupabaseRequestAuth(
    req.headers?.authorization ?? req.headers?.Authorization
  );
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi pada server.',
      });
    }

    let parsedBody: {
      rawText?: string;
      fileBase64?: string;
      mimeType?: string;
    } = {};

    if (typeof req.body === 'string') {
      try {
        parsedBody = JSON.parse(req.body);
      } catch {
        return res.status(400).json({
          error: 'Format JSON pada request body tidak valid.',
        });
      }
    } else if (req.body && typeof req.body === 'object') {
      parsedBody = req.body as typeof parsedBody;
    }

    const { rawText, fileBase64, mimeType } = parsedBody;
    if (!rawText && !fileBase64) {
      return res.status(400).json({
        error: 'Teks SPO atau file dokumen harus disertakan untuk ekstraksi.',
      });
    }

    const result = await extractSpoWithGemini(apiKey, {
      rawText,
      fileBase64,
      mimeType,
    });

    return res.status(200).json({ result });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal mengekstrak dokumen dengan AI.';
    return res.status(500).json({ error: message });
  }
}
