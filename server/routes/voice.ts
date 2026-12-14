import express, { type Request, type Response } from 'express';
import { getDb, saveDbAsync, saveLocalOnly } from '../db/database.ts';
import {
  askVoiceTextWithMemory,
  getVoiceConfig,
  loadCustomerLifetimeMemory,
} from '../services/voiceAgent.ts';

const router = express.Router();

// 1. Public non-secret Voice Agent configuration
router.get('/config', async (_req: Request, res: Response) => {
  try {
    const cfg = await getVoiceConfig();
    res.json({
      enabled: cfg.enabled,
      agentName: cfg.agentName,
      voiceName: cfg.voiceName,
      greeting: cfg.greeting,
      hotlineNumber: cfg.hotlineNumber,
      autoAnswer: cfg.autoAnswer,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load voice configuration' });
  }
});

// 1.5 Fetch Lifetime Conversation History for the caller
router.get('/history', async (req: Request, res: Response) => {
  try {
    const userId = String(req.query.userId || '').trim() || undefined;
    const callerPhone = String(req.query.phone || '').trim() || undefined;
    const clientId = String(req.query.clientId || '').trim() || undefined;

    if (!userId && !callerPhone && !clientId) {
      return res.json({ transcripts: [], totalInteractions: 0 });
    }

    const memory = await loadCustomerLifetimeMemory({ userId, callerPhone, clientId });
    return res.json({
      transcripts: memory.recentTurns.map((t, idx) => ({
        id: `mem-${idx}-${Date.now()}`,
        speaker: t.speaker,
        text: t.text,
        time: t.time,
      })),
      totalInteractions: memory.totalInteractions,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load memory history' });
  }
});

// 2. Quick Text Q&A Fallback with Lifetime Memory
router.post('/ask', async (req: Request, res: Response) => {
  try {
    const question = String(req.body?.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'অনুগ্রহ করে আপনার প্রশ্নটি লিখুন।' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'সার্ভারে Gemini API কী কনফিগার করা নেই।' });
    }

    const answer = await askVoiceTextWithMemory({
      question,
      userId: req.body?.userId ? String(req.body.userId) : undefined,
      callerPhone: req.body?.phone ? String(req.body.phone) : undefined,
      clientId: req.body?.clientId ? String(req.body.clientId) : undefined,
      clientHistory: Array.isArray(req.body?.history) ? req.body.history : undefined,
    });

    return res.json({
      success: true,
      answer,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'উত্তর পেতে সমস্যা হয়েছে।' });
  }
});

// 3. Submit Human Callback Request (from Voice Drawer or restricted WebView fallback)
router.post('/callback', async (req: Request, res: Response) => {
  try {
    const callerName = String(req.body?.callerName || '').trim() || 'ভয়েস কলার';
    const callerPhone = String(req.body?.callerPhone || '').trim();
    const topic = String(req.body?.topic || 'সাপোর্ট কলব্যাক অনুরোধ').trim();

    if (!callerPhone || callerPhone.length < 10) {
      return res.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন।' });
    }

    const db = await getDb();
    const id = `cb-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date().toISOString();

    db.run(
      `INSERT INTO voice_calls (id, caller_phone, customer_name, channel, status, duration_seconds, callback_note, resolved, created_at)
       VALUES (?, ?, ?, 'CALLBACK_FORM', 'CALLBACK_REQUESTED', 0, ?, 0, ?)`,
      [id, callerPhone, callerName, topic, now]
    );
    saveLocalOnly();

    return res.json({
      success: true,
      id,
      message: 'আপনার কলব্যাক অনুরোধটি সাপোর্ট টিমের কাছে পাঠানো হয়েছে।',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'কলব্যাক রিকোয়েস্ট সেভ করা যায়নি।' });
  }
});

// 4. Standardized Telephony Incoming Call Webhook (Twilio / Telnyx TwiML Compatible)
router.post('/webhook', async (req: Request, res: Response) => {
  try {
    const cfg = await getVoiceConfig();
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https');
    const wsProto = proto.includes('https') ? 'wss' : 'ws';
    const streamUrl = `${wsProto}://${host}/ws/voice-telephony`;
    const callerFrom = String(req.body?.From || req.query?.From || '');

    if (!cfg.enabled || !cfg.autoAnswer) {
      res.type('text/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say language="bn-BD">Assalamu Alaikum, Trust Fund i-Banking support is currently offline. Please try again shortly.</Say>
</Response>`);
      return;
    }

    res.type('text/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${streamUrl}">
      <Parameter name="from" value="${callerFrom.replace(/"/g, '')}" />
    </Stream>
  </Connect>
</Response>`);
  } catch (err: any) {
    res.status(500).type('text/xml').send('<Response><Hangup/></Response>');
  }
});

// 5. Admin Voice Control Center Summary (Config + Recent Call Logs)
router.get('/admin/summary', async (_req: Request, res: Response) => {
  try {
    const db = await getDb();
    const cfg = await getVoiceConfig();

    const callsQuery = db.exec(`
      SELECT id, caller_phone, customer_name, user_id, channel, status, duration_seconds,
             transcript_summary, callback_note, resolved, created_at, ended_at
      FROM voice_calls
      ORDER BY created_at DESC
      LIMIT 60
    `);

    const calls = (callsQuery[0]?.values || []).map((r) => ({
      id: r[0] as string,
      callerPhone: (r[1] as string) || '—',
      customerName: (r[2] as string) || 'অজানা কলার',
      userId: (r[3] as string) || null,
      channel: (r[4] as string) || 'WEB_CALL',
      status: (r[5] as string) || 'COMPLETED',
      durationSeconds: Number(r[6] || 0),
      transcriptSummary: (r[7] as string) || '',
      callbackNote: (r[8] as string) || '',
      resolved: Boolean(r[9]),
      createdAt: r[10] as string,
      endedAt: (r[11] as string) || null,
    }));

    return res.json({
      config: cfg,
      calls,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load voice summary' });
  }
});

// 6. Admin Save Voice Agent Settings
router.post('/admin/settings', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const db = await getDb();
    const now = new Date().toISOString();

    const entries: Array<[string, string]> = [
      ['voice_agent_enabled', String(body.enabled !== false)],
      ['voice_agent_name', String(body.agentName || 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)').trim()],
      ['voice_agent_voice', String(body.voiceName || 'Kore').trim()],
      ['voice_agent_greeting', String(body.greeting || '').trim()],
      ['voice_agent_custom_instructions', String(body.customInstructions || '').trim()],
      ['voice_hotline_number', String(body.hotlineNumber || '').trim()],
      ['voice_auto_answer', String(body.autoAnswer !== false)],
    ];

    for (const [k, v] of entries) {
      db.run(
        `INSERT OR REPLACE INTO system_settings (key, value, description, updated_at, updated_by)
         VALUES (?, ?, (SELECT description FROM system_settings WHERE key = ?), ?, 'ADMIN')`,
        [k, v, k, now]
      );
    }

    await saveDbAsync();
    return res.json({ success: true, message: 'ভয়েস এজেন্ট সেটিংস সংরক্ষণ করা হয়েছে!' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save voice settings' });
  }
});

// 7. Admin Resolve Callback Request
router.post('/admin/calls/:callId/resolve', async (req: Request, res: Response) => {
  try {
    const callId = String(req.params.callId || '').trim();
    const db = await getDb();
    db.run(`UPDATE voice_calls SET resolved = 1, status = 'RESOLVED' WHERE id = ?`, [callId]);
    saveLocalOnly();
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update call status' });
  }
});

export default router;
