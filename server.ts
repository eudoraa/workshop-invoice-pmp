import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractSpoWithGemini } from './lib/spoExtractor.js';
import { verifySupabaseRequestAuth } from './lib/verifySupabaseAuth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));

  app.post('/api/extract-spo', async (req: Request, res: Response) => {
    const authCheck = await verifySupabaseRequestAuth(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }

    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(500).json({
          error: 'GEMINI_API_KEY belum dikonfigurasi pada server.',
        });
        return;
      }

      const { rawText, fileBase64, mimeType } = req.body as {
        rawText?: string;
        fileBase64?: string;
        mimeType?: string;
      };

      if (!rawText && !fileBase64) {
        res.status(400).json({
          error: 'Teks SPO atau file dokumen harus disertakan untuk ekstraksi.',
        });
        return;
      }

      const result = await extractSpoWithGemini(apiKey, {
        rawText,
        fileBase64,
        mimeType,
      });

      res.json({ result });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal mengekstrak dokumen dengan AI.';
      res.status(500).json({ error: message });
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
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Workshop Invoice System server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
