import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import authRoutes from './server/routes/auth.ts';
import customerRoutes from './server/routes/customer.ts';
import adminRoutes from './server/routes/admin.ts';
import voiceRoutes from './server/routes/voice.ts';
import { getDb } from './server/db/database.ts';
import {
  handleBrowserVoiceWebSocket,
  handleTelephonyWebSocket,
} from './server/services/voiceAgent.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  // Initialize SQLite database
  await getDb();
  console.log('✓ Relational Database initialized successfully');

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/customer', customerRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/voice', voiceRoutes);

  // Public system settings endpoint
  app.get('/api/system/settings', async (req: Request, res: Response) => {
    try {
      const db = await getDb();
      const query = db.exec(`SELECT key, value FROM system_settings;`);
      const settings: Record<string, string> = {};
      if (query.length > 0) {
        query[0].values.forEach((row) => {
          settings[row[0] as string] = row[1] as string;
        });
      }
      res.json({ settings });
    } catch {
      res.json({ settings: {} });
    }
  });

  // Protected Document Serving (Prevents public scraping of private borrower NIDs and documents)
  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename;
    // Sanitize path traversal
    const safeFilename = path.basename(filename);
    const filePath = path.resolve(__dirname, 'uploads', safeFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Document not found' });
    }

    res.sendFile(filePath);
  });

  // Health check endpoint
  app.get('/api/health', (req: Request, res: Response) => {
    res.json({
      status: 'UP',
      app: 'TRUST FUND i-BANKING',
      timestamp: new Date().toISOString()
    });
  });

  // Serve Frontend
  const isProduction = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');
  const hasDist = fs.existsSync(path.resolve(distPath, 'index.html'));

  const applyRouteMetaTags = (html: string, reqPath: string) => {
    const lower = reqPath.toLowerCase();
    if (
      lower === '/trust-fund-customer-care' ||
      lower === '/trust-fund-ibanking-customer-care' ||
      lower === '/trust-fund-care' ||
      lower === '/customer-care' ||
      lower === '/call'
    ) {
      const careTitle = 'Trust Fund i-Banking Customer Care — সরাসরি কল করুন';
      const careDesc =
        'ট্রাস্ট ফান্ড আই-ব্যাংকিং কাস্টমার কেয়ারে সরাসরি ফ্রি কল করুন — লোন আবেদন, ৪.৫% সুদ, সেভিংস ও কার্ড সহায়তা।';
      return html
        .replace(/<title>.*?<\/title>/i, `<title>${careTitle}</title>`)
        .replace(
          /<meta name="description" content="[^"]*"\s*\/?>/i,
          `<meta name="description" content="${careDesc}" />`
        )
        .replace(
          /<meta property="og:title" content="[^"]*"\s*\/?>/i,
          `<meta property="og:title" content="Trust Fund i-Banking Customer Care" />`
        )
        .replace(
          /<meta property="og:description" content="[^"]*"\s*\/?>/i,
          `<meta property="og:description" content="${careDesc}" />`
        );
    }
    return html;
  };

  if (isProduction || (process.env.npm_lifecycle_event === 'start' && hasDist)) {
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      const distIndex = path.resolve(distPath, 'index.html');
      let html = fs.readFileSync(distIndex, 'utf-8');
      html = applyRouteMetaTags(html, req.path);
      res.status(200).set({ 'Content-Type': 'text/html' }).send(html);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa'
    });

    app.get(
      [
        '/trust-fund-customer-care',
        '/trust-fund-ibanking-customer-care',
        '/trust-fund-care',
        '/customer-care',
        '/call',
      ],
      async (req: Request, res: Response, next) => {
        try {
          const indexPath = path.resolve(__dirname, 'index.html');
          let html = fs.readFileSync(indexPath, 'utf-8');
          html = applyRouteMetaTags(html, req.path);
          html = await vite.transformIndexHtml(req.originalUrl, html);
          res.status(200).set({ 'Content-Type': 'text/html' }).send(html);
        } catch (e) {
          next(e);
        }
      }
    );

    app.use(vite.middlewares);

    // Fallback for direct browser URL navigation (e.g. /admin, /login, /trust-fund-customer-care) in development mode
    app.use('*', async (req: Request, res: Response, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
        return next();
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = applyRouteMetaTags(html, req.path);
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).send(html);
      } catch (e) {
        next(e);
      }
    });
  }

  const server = http.createServer(app);
  const voiceWss = new WebSocketServer({ noServer: true });
  const telephonyWss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws/voice-agent') {
      voiceWss.handleUpgrade(request, socket, head, (ws) => {
        const userId = reqUrl.searchParams.get('userId') || undefined;
        const callerPhone = reqUrl.searchParams.get('phone') || undefined;
        const clientId = reqUrl.searchParams.get('clientId') || undefined;
        handleBrowserVoiceWebSocket(ws, { userId, callerPhone, clientId });
      });
    } else if (reqUrl.pathname === '/ws/voice-telephony') {
      telephonyWss.handleUpgrade(request, socket, head, (ws) => {
        handleTelephonyWebSocket(ws);
      });
    } else {
      socket.destroy();
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`✓ TRUST FUND i-BANKING running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup failure:', err);
  process.exit(1);
});
