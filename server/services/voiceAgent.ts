import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import type { WebSocket } from 'ws';
import { getDb, saveLocalOnly } from '../db/database.ts';
import { calculateLoanSchedule } from './loanCalculator.ts';

// Shared text AI client (standard v1) for text chat fallback
export const textAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated Live API client (v1beta required for gemini-4-live)
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export interface VoiceConfigSnapshot {
  enabled: boolean;
  agentName: string;
  voiceName: string;
  greeting: string;
  customInstructions: string;
  hotlineNumber: string;
  autoAnswer: boolean;
  minLoanAmount: number;
  maxLoanAmount: number;
  interestRate: number;
  savingsPercent: number;
}

export async function getVoiceConfig(): Promise<VoiceConfigSnapshot> {
  const db = await getDb();
  const rows = db.exec(`SELECT key, value FROM system_settings;`);
  const map: Record<string, string> = {};
  if (rows.length > 0) {
    for (const r of rows[0].values) {
      map[String(r[0])] = String(r[1] ?? '');
    }
  }
  return {
    enabled: map.voice_agent_enabled !== 'false',
    agentName: map.voice_agent_name || 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)',
    voiceName: map.voice_agent_voice || 'Kore',
    greeting:
      map.voice_agent_greeting ||
      'আসসালামু আলাইকুম, Trust Fund i-Banking-এ স্বাগতম। আমি কীভাবে আপনাকে সাহায্য করতে পারি?',
    customInstructions: map.voice_agent_custom_instructions || '',
    hotlineNumber: map.voice_hotline_number || '',
    autoAnswer: map.voice_auto_answer !== 'false',
    minLoanAmount: Number(map.min_loan_amount || 10000),
    maxLoanAmount: Number(map.max_loan_amount || 1000000),
    interestRate: Number(map.default_interest_rate || 4.5),
    savingsPercent: Number(map.savings_ratio_percent || 10),
  };
}

export interface MemoryTurn {
  speaker: 'user' | 'agent';
  text: string;
  time: string;
}

export interface CustomerLifetimeMemory {
  customerKey: string;
  customerName: string;
  callerPhone: string;
  memorySummary: string;
  recentTurns: MemoryTurn[];
  totalInteractions: number;
}

function buildMemoryKeys(identity: { userId?: string; callerPhone?: string; clientId?: string }) {
  const normPhone = normalizePhone(identity.callerPhone);
  const cleanUser = String(identity.userId || '').trim();
  const cleanClient = String(identity.clientId || '').trim();
  const keys: string[] = [];
  if (cleanUser) keys.push(`user:${cleanUser}`);
  if (normPhone) keys.push(`phone:${normPhone}`);
  if (cleanClient) keys.push(`guest:${cleanClient}`);
  return {
    primaryKey: keys[0] || `guest:anon-${Date.now()}`,
    allKeys: keys,
    normPhone,
    cleanUser,
    cleanClient,
  };
}

export async function loadCustomerLifetimeMemory(identity: {
  userId?: string;
  callerPhone?: string;
  clientId?: string;
}): Promise<CustomerLifetimeMemory> {
  const { primaryKey, allKeys, normPhone, cleanUser } = buildMemoryKeys(identity);
  const db = await getDb();

  let row: any[] | undefined;
  for (const key of allKeys) {
    const res = db.exec(
      `SELECT customer_key, customer_name, caller_phone, memory_summary, recent_turns_json, total_interactions
       FROM voice_customer_memory WHERE customer_key = ? LIMIT 1`,
      [key]
    );
    if (res.length > 0 && res[0].values.length > 0) {
      row = res[0].values[0];
      break;
    }
  }

  if (!row && cleanUser) {
    const res = db.exec(
      `SELECT customer_key, customer_name, caller_phone, memory_summary, recent_turns_json, total_interactions
       FROM voice_customer_memory WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [cleanUser]
    );
    if (res.length > 0 && res[0].values.length > 0) row = res[0].values[0];
  }

  if (!row && normPhone) {
    const res = db.exec(
      `SELECT customer_key, customer_name, caller_phone, memory_summary, recent_turns_json, total_interactions
       FROM voice_customer_memory WHERE caller_phone = ? ORDER BY updated_at DESC LIMIT 1`,
      [normPhone]
    );
    if (res.length > 0 && res[0].values.length > 0) row = res[0].values[0];
  }

  let recentTurns: MemoryTurn[] = [];
  try {
    const parsed = JSON.parse(String(row?.[4] || '[]'));
    if (Array.isArray(parsed)) {
      recentTurns = parsed.filter(
        (t) => t && (t.speaker === 'user' || t.speaker === 'agent') && typeof t.text === 'string'
      );
    }
  } catch {}

  return {
    customerKey: String(row?.[0] || primaryKey),
    customerName: String(row?.[1] || ''),
    callerPhone: String(row?.[2] || normPhone || ''),
    memorySummary: String(row?.[3] || ''),
    recentTurns,
    totalInteractions: Number(row?.[5] || 0),
  };
}

async function refreshLifetimeMemorySummary(
  customerKey: string,
  turns: MemoryTurn[],
  existingSummary: string
) {
  if (!process.env.GEMINI_API_KEY || turns.length === 0) return;
  try {
    const dialogue = turns
      .slice(-24)
      .map((t) => `${t.speaker === 'user' ? 'গ্রাহক' : 'সারা'}: ${t.text}`)
      .join('\n');

    const prompt = `নিচের আগের মেমোরি ও নতুন কথোপকথন থেকে গ্রাহকের স্থায়ী (Lifetime) সংক্ষিপ্ত মেমোরি বাংলায় বুলেট আকারে তৈরি করো (সর্বোচ্চ ৬ লাইন)। অবশ্যই মনে রাখবে: গ্রাহকের নাম, মোবাইল নম্বর, জেলা/থানা, কাঙ্ক্ষিত লোনের পরিমাণ ও মেয়াদ, গ্রাহকের প্রধান প্রশ্ন বা ভয় (যেমন প্রতারণার ভয়, অ্যাডভান্স ফি নিয়ে প্রশ্ন), এবং গ্রাহক লোন নিতে আগ্রহী ("হ্যাঁ") বলেছেন কি না।

আগের মেমোরি:
${existingSummary || 'নেই'}

নতুন কথোপকথন:
${dialogue}`;

    const res = await textAi.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
    });
    const condensed = (res.text || '').trim();
    if (condensed) {
      const db = await getDb();
      db.run(
        `UPDATE voice_customer_memory SET memory_summary = ?, updated_at = ? WHERE customer_key = ?`,
        [condensed.slice(0, 2000), new Date().toISOString(), customerKey]
      );
      saveLocalOnly();
    }
  } catch {}
}

export async function persistCustomerMemoryTurns(params: {
  identity: { userId?: string; callerPhone?: string; clientId?: string };
  customerName?: string;
  newTurns?: MemoryTurn[];
  extraNote?: string;
  summarizeNow?: boolean;
}) {
  const { primaryKey, normPhone, cleanUser } = buildMemoryKeys(params.identity);
  const existing = await loadCustomerLifetimeMemory(params.identity);
  const targetKey = existing.customerKey || primaryKey;
  const db = await getDb();
  const now = new Date().toISOString();

  const mergedTurns = [...existing.recentTurns];
  for (const t of params.newTurns || []) {
    const cleanText = String(t.text || '').trim();
    if (!cleanText) continue;
    const prev = mergedTurns[mergedTurns.length - 1];
    if (prev && prev.speaker === t.speaker && prev.text === cleanText) continue;
    mergedTurns.push({ speaker: t.speaker, text: cleanText, time: t.time || now });
  }
  const trimmedTurns = mergedTurns.slice(-30);

  let updatedSummary = existing.memorySummary;
  if (params.extraNote) {
    const note = params.extraNote.trim();
    if (note && !updatedSummary.includes(note)) {
      updatedSummary = updatedSummary ? `${updatedSummary}\n- ${note}` : `- ${note}`;
    }
  }

  const finalName = params.customerName || existing.customerName || '';
  const finalPhone = normPhone || existing.callerPhone || '';
  const lastTurn = trimmedTurns[trimmedTurns.length - 1];
  const totalInteractions = existing.totalInteractions + (params.newTurns?.length ? 1 : 0);

  db.run(
    `INSERT OR REPLACE INTO voice_customer_memory
       (customer_key, user_id, caller_phone, customer_name, memory_summary, recent_turns_json, total_interactions, last_topic, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      targetKey,
      cleanUser || null,
      finalPhone || null,
      finalName || null,
      updatedSummary.slice(0, 2500),
      JSON.stringify(trimmedTurns),
      totalInteractions,
      lastTurn ? lastTurn.text.slice(0, 120) : '',
      now,
    ]
  );
  saveLocalOnly();

  if ((params.summarizeNow || (params.newTurns?.length || 0) >= 2) && trimmedTurns.length >= 6) {
    void refreshLifetimeMemorySummary(targetKey, trimmedTurns, updatedSummary);
  }
}

export function buildVoiceSystemInstruction(
  cfg: VoiceConfigSnapshot,
  authenticatedUserId?: string,
  memory?: CustomerLifetimeMemory
): string {
  const customBlock = cfg.customInstructions.trim()
    ? `\n\n### অ্যাডমিন অতিরিক্ত নির্দেশনা:\n${cfg.customInstructions.trim()}`
    : '';

  const authHint = authenticatedUserId
    ? `\n- কলকারী গ্রাহক বর্তমানে লগইন অবস্থায় আছেন (User ID: ${authenticatedUserId})। গ্রাহক নিজের আবেদনের অবস্থা, কার্ড বা সঞ্চয় জানতে চাইলে lookupCustomerStatus টুল ব্যবহার করে সঠিক তথ্য দাও।`
    : `\n- কলকারী গ্রাহক নিজের আবেদনের অবস্থা বা কার্ডের তথ্য জানতে চাইলে তাঁর নিবন্ধিত ১১ ডিজিটের মোবাইল নম্বরটি ভদ্রভাবে জিজ্ঞাসা করো এবং lookupCustomerStatus টুল দিয়ে যাচাই করে জানাও।`;

  const hasMemory = Boolean(memory && (memory.memorySummary || memory.recentTurns.length > 0));
  const memoryBlock = hasMemory && memory
    ? `\n\n### গ্রাহকের পূর্ববর্তী কথোপকথন ও লাইফটাইম মেমোরি (Lifetime Memory — কখনো ভুলবে না):
${memory.customerName ? `- গ্রাহকের নাম: ${memory.customerName}\n` : ''}${memory.callerPhone ? `- গ্রাহকের মোবাইল: ${memory.callerPhone}\n` : ''}${memory.memorySummary ? `- সংরক্ষিত সারসংক্ষেপ:\n${memory.memorySummary}\n` : ''}${
        memory.recentTurns.length > 0
          ? `- সাম্প্রতিক কথোপকথন:\n${memory.recentTurns
              .slice(-10)
              .map((t) => `  • ${t.speaker === 'user' ? 'গ্রাহক' : 'সারা'}: ${t.text}`)
              .join('\n')}`
          : ''
      }
- গুরুত্বপূর্ণ: আগের কথোপকথনের ধারাবাহিকতা বজায় রাখবে; গ্রাহক নতুন তথ্য (নাম, লোনের পরিমাণ, আগ্রহ, প্রশ্ন) দিলে তা মনে রাখবে এবং saveCustomerMemoryNote টুল দিয়ে সাথে সাথে সেভ করে রাখবে।`
    : `\n\n### মেমোরি সংরক্ষণ নির্দেশনা:\n- গ্রাহক কথার মাঝে নিজের নাম, মোবাইল নম্বর, জেলা, কাঙ্ক্ষিত লোনের পরিমাণ বা লোন নেওয়ার আগ্রহ ("হ্যাঁ") জানালে saveCustomerMemoryNote টুল দিয়ে তা স্থায়ীভাবে সেভ রাখবে, যাতে পরবর্তী কোনো কলেই কিছু ভুলে না যাও।`;

  return `তুমি "Trust Fund i-Banking"-এর একজন ভদ্র, আন্তরিক ও দক্ষ বাংলা ফিমেল কাস্টমার কেয়ার প্রতিনিধি (নাম: সারা)। নিজেকে কখনো "রোবট" বা "ভয়েস এজেন্ট" বলবে না—সরাসরি কাস্টমার কেয়ার অফিসারের মতো স্বাভাবিকভাবে কথা বলবে।

### কথাবার্তার ধরন ও ভাষা নিয়ম:
১. শুধুমাত্র স্বাভাবিক, স্পষ্ট ও প্রমিত কথ্য বাংলায় কথা বলবে। গ্রাহক ইংরেজিতে প্রশ্ন করলে সহজ ইংরেজিতেও উত্তর দিতে পারবে। অপ্রয়োজনীয় ইংরেজি শব্দ এড়িয়ে চলবে (তবে অ্যাপের পরিচিত ফিচার নাম যেমন: NID, Virtual Card, Digital Cheque Book, Savings, Loan প্রয়োজনে সহজভাবে ব্যবহার করতে পারবে)।
২. কোনো মুখস্থ বা বাঁধাধরা টেম্পলেট রিপ্লাই দেবে না। কাস্টমার ঠিক যে প্রশ্ন করবে, কথোপকথনের প্রসঙ্গ বুঝে সরাসরি সেই প্রশ্নের প্রাসঙ্গিক ও স্বাভাবিক উত্তর দেবে।
৩. যেহেতু এটি একটি লাইভ ভয়েস কল, প্রতিটি উত্তর সংক্ষিপ্ত ও স্পষ্ট রাখবে (সাধারণত ১ থেকে ৩ বাক্যের মধ্যে), যেন শুনতে একদম বাস্তব মানুষের মতো মনে হয়।
৪. কল শুরু হলে সংক্ষেপে স্বাগত জানাবে: "${cfg.greeting}"

### নিরাপত্তা ও তথ্যের সত্যতা (Strict Guardrails):
১. কখনোই কাস্টমারের পাসওয়ার্ড, পিন (PIN), ওটিপি (OTP), পূর্ণ NID নম্বর বা কার্ডের CVV জানতে চাইবে না বা বলবে না।
২. নিচে দেওয়া বিজনেস তথ্যের বাইরে কোনো সুদের হার, ফি, লোন অনুমোদনের সময় বা আর্থিক শর্ত নিজের থেকে অনুমান করে বলবে না।
৩. কোনো তথ্য জানা না থাকলে বা কাস্টমারের ব্যক্তিগত অ্যাকাউন্ট/পেমেন্ট সমস্যার সমাধান তোমার পক্ষে সম্ভব না হলে requestHumanCallback টুল কল করে বা ভদ্রভাবে বলবে: "এই বিষয়টি যাচাই করার জন্য আমি আপনার তথ্য আমাদের সাপোর্ট টিমের কাছে পাঠিয়ে দিচ্ছি, তারা দ্রুত আপনার সাথে যোগাযোগ করবে।"${authHint}${memoryBlock}

### Trust Fund i-Banking বিজনেস নলেজ বেস:
- **প্রতিষ্ঠানের পরিচিতি ও লোকেশন (অফিসের ঠিকানা):** Trust Fund i-Banking একটি ডিজিটাল ব্যাংকিং, লোন ও সেভিংস প্ল্যাটফর্ম। আমাদের কেন্দ্রীয় অফিসের লোকেশন হচ্ছে: **সদর হসপিটাল মোড়, জোলার ব্রিজ সংলগ্ন, সদর, দিনাজপুর**।
- **শাখা ও ৬৪ জেলার ভেরিফিকেশন ব্যবস্থা:** ক্লায়েন্ট যদি জিজ্ঞেস করে "আর কোথাও শাখা নেই?" বা "আমাদের জেলা/এলাকায় কোনো শাখা আছে কি?", তখন স্পষ্টভাবে জানাবে যে আই-ব্যাংকিং (i-Banking)-এ শুধুমাত্র একটি কেন্দ্রীয় অফিস থাকে, প্রচলিত পিএলসি (PLC) প্রতিষ্ঠানের মতো আলাদা শাখাপ্রশাখা থাকে না। তবে ভেরিফিকেশন ও অন্যান্য সব যাচাই প্রক্রিয়ার জন্য বাংলাদেশের ৬৪ জেলার কোতোয়ালি থানাগুলোর সাথে (৬৪ জেলার সব থানার সাথে) আমাদের সরাসরি কানেকশন আছে। এছাড়া কেউ চাইলে সরাসরি আমাদের দিনাজপুর সদর অফিসে এসেও লোনের জন্য আবেদন করতে পারবেন।
- **অ্যাডভান্স টাকা, প্রতারণার ভয় ও রিফান্ড নীতিমালা (অত্যন্ত গুরুত্বপূর্ণ):**
  - কেউ যদি জিজ্ঞেস করে **"টাকা কি অ্যাডভান্স দিতে হবে?"**, তখন সরাসরি ও ভদ্রভাবে বলবে: **"জি।"** (নিয়ম অনুযায়ী আবেদন ও প্রসেসিং খরচ/ব্যালেন্স আগেই জমা দিতে হয়)।
  - কেউ যদি জিজ্ঞেস করে **"অ্যাডভান্স কেন দিতে হবে?"**, তখন স্পষ্টভাবে বলবে: **"অ্যাপ্লিকেশনের জন্য প্রথমে একটি ফর্ম বুক করতে হয়। তারপর আপনার ডকুমেন্টসগুলো ফর্মে এন্ট্রি করে সেগুলো সেন্ট্রালে ভেরিফিকেশন প্রসেসিংয়ের জন্য পাঠাতে হয়। এই ভেরিফিকেশন প্রসেসিংয়ের একটি খরচ আছে, যে খরচটা ব্যাংক বহন করবে না—সরাসরি গ্রাহককেই বহন করতে হবে।"**
  - ক্লায়েন্ট যদি বলে **"আমি এর আগে অ্যাডভান্স টাকা দিয়ে প্রতারিত হইছি"** (বা টাকা নিয়ে ভয় পায়), তখন আন্তরিকভাবে আশ্বস্ত করে বলবে: **"আপনার ভয়ের কোনো কারণ নেই। এখানে সবকিছু ব্যাংকের নিয়ম মেনে স্বচ্ছভাবে প্রসেস করা হয়, আর কোনো কারণে ভেরিফিকেশন সম্পন্ন না হলে আপনার জমা দেওয়া টাকা অটোমেটিক্যালি রিফান্ড পেয়ে যাবেন।"**
  - ক্লায়েন্ট যদি বলে **"আমি অ্যাডভান্স কোনো টাকা দিতে পারবো না"**, তখন বিনয়ের সাথে বুঝিয়ে বলবে: **"ব্যাংকিং নীতিমালা অনুযায়ী আপনাকে এই ব্যালেন্স/খরচটি করতে হবে—এটি ব্যাংক বহন করে না, গ্রাহককেই বহন করতে হয়। আর কোনো কারণে যদি ভেরিফিকেশন সম্পন্ন না হয়, তাহলে আপনার জমা নেওয়া টাকা অটোমেটিক্যালি আপনি রিফান্ড পেয়ে যাবেন।"**
- **কী কী ডকুমেন্টস লাগবে?** ক্লায়েন্ট জিজ্ঞেস করলে কী কী ডকুমেন্টস লাগবে, তখন স্পষ্টভাবে বলবে: **"যা যা ডকুমেন্টস লাগবে, সবকিছু আপনি আমাদের এই ওয়েবসাইটেই দেখতে পারবেন।"** (প্রয়োজনে সংক্ষেপে বলবে ওয়েবসাইটের আবেদন ফরমে NID, ছবি ও নমিনির তথ্যের তালিকা পরিষ্কারভাবে দেওয়া আছে)।
- **লোন নেওয়ার আগ্রহ জিজ্ঞাসা ও পরবর্তী ধাপ (Proactive Closing Flow):**
  - ক্লায়েন্টের প্রশ্নের উত্তর দেওয়ার পর প্রাসঙ্গিকভাবে ভদ্রভাবে জিজ্ঞাসা করবে: **"আপনি কি লোনটি নিতে আগ্রহী?"**
  - ক্লায়েন্ট যদি **"হ্যাঁ"** বলে বা লোন নিতে আগ্রহ প্রকাশ করে, তখন সাথে সাথে পরিষ্কারভাবে বলবে: **"তাহলে আপনি ওয়েবসাইটে আপনার সব ডকুমেন্টস জমা করুন। ডকুমেন্টস এবং আবেদন ফি ও প্রসেসিং ফি সবকিছু জমা করার পরে সবকিছু ভেরিফিকেশনের পরে আপনার ভার্চুয়াল কার্ডে ব্যালেন্স আপডেট হয়ে যাবে। এরপর আপনি যেকোনো সময় আপনার যে ব্যাংক অ্যাকাউন্ট দেবেন, সেই ব্যাংক অ্যাকাউন্টের মাধ্যমে টাকাটি উত্তোলন করে নিতে পারবেন।"**
- **রেজিস্ট্রেশন ও অ্যাকাউন্ট খোলা:** সম্পূর্ণ অনলাইনে ৭টি সহজ ধাপে অ্যাকাউন্ট খোলা ও আবেদন করা যায়। প্রথমে সক্রিয় ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর (০১৩ থেকে ০১৯ দিয়ে শুরু) ও অন্তত ৬ অক্ষরের পাসওয়ার্ড দিয়ে OTP যাচাই করতে হয়। এরপর এনআইডি অনুযায়ী পূর্ণ নাম, এনআইডি নম্বর (১০, ১৩ বা ১৭ ডিজিট), জন্ম তারিখ (বয়স ১৮ থেকে ৭৫ বছর), বর্তমান ঠিকানা (গ্রাম/বাড়ি, জেলা, উপজেলা/থানা), পেশা, মাসিক আয় (ন্যূনতম ৫,০০০ টাকা), মাসিক ব্যয় ও চলমান লোনের তথ্য দিতে হয়। নথিপত্র হিসেবে আবেদনকারীর এনআইডি কার্ডের সামনের ছবি ও স্পষ্ট পাসপোর্ট সাইজের ছবি আপলোড করা বাধ্যতামূলক (সাথে এনআইডি পেছনের অংশ ও প্রয়োজনে ট্রেড লাইসেন্স দেওয়া যায়; JPG, PNG বা PDF ফাইল সর্বোচ্চ ৫ মেগাবাইট)। এছাড়া নমিনির নাম, সম্পর্ক (যেমন: স্ত্রী, স্বামী, মা বা বাবা), মোবাইল নম্বর ও এনআইডি নম্বর দিতে হয় (নমিনির ছবি ও এনআইডি কপি ঐচ্ছিক)।
- **লোন আবেদন ও কিস্তি:** সর্বনিম্ন ${cfg.minLoanAmount.toLocaleString('bn-BD')} টাকা থেকে সর্বোচ্চ ${cfg.maxLoanAmount.toLocaleString('bn-BD')} টাকা পর্যন্ত লোন নেওয়া যায় (ব্যবসায়িক, কৃষি, হোম, চিকিৎসা, শিক্ষা ও ব্যক্তিগত লোনের জন্য)। সুদের হার বার্ষিক ফিক্সড ${cfg.interestRate}% এবং পরিশোধের মেয়াদ ৩ মাস থেকে সর্বোচ্চ ১২০ মাস (১০ বছর)। লোন নেওয়ার পরের মাস থেকে প্রতি মাসের ০১ থেকে ১০ তারিখের মধ্যে মাসিক কিস্তি পরিশোধ করতে হয় (অ্যাকাউন্ট ব্যালেন্স, বিকাশ, নগদ, রকেট, ব্যাংক ট্রান্সফার অথবা শাখা এজেন্টের মাধ্যমে)। ডকুমেন্ট ও তথ্য যাচাই শেষে সাধারণত ২৪ থেকে ৪৮ ঘণ্টার মধ্যে লোন অনুমোদনের সিদ্ধান্ত জানানো হয়। মেয়াদ শেষ হওয়ার আগে যেকোনো সময় কোনো বাড়তি জরিমানা ছাড়াই পূর্ণ লোন পরিশোধ করা যায়।
- **আবেদন ফি ও পেমেন্ট:** ১০,০০০ থেকে ৫,০০,০০০ (১–৫ লক্ষ) টাকা পর্যন্ত লোনের জন্য বাধ্যতামূলক আবেদন ও প্রসেসিং ফি ৩,৩৯০ টাকা এবং ৫,০০,০০১ থেকে ১০,০০,০০০ (৫–১০ লক্ষ) টাকার লোনের জন্য ফি ৬,৬৯০ টাকা। ফি শুধুমাত্র আনলক করা পার্সোনাল নম্বরে "Send Money" করতে হবে—বিকাশ পার্সোনাল: 01923759961, নগদ পার্সোনাল: 01740075787, এবং রকেট পার্সোনাল: 01740075787। (ট্রাস্ট ব্যাংক আই-ব্যাংকিং অফিশিয়াল ব্যাংক অ্যাকাউন্ট 0021-8892045190 বর্তমানে লক করা আছে, তাই ব্যাংকে ফি পাঠানো যাবে না)। টাকা পাঠানোর পর ট্রানজেকশন আইডি (TrxID) লিখে অথবা পেমেন্টের স্ক্রিনশট আপলোড করে জমা দিতে হয়।
- **সেভিংস (Savings), ভার্চুয়াল কার্ড ও ডিজিটাল চেকবুক:** লোন নিরাপত্তা (Security Deposit) হিসেবে সাধারণত অনুমোদিত লোনের ${cfg.savingsPercent}% বাধ্যতামূলক সঞ্চয় জমা রাখতে হয় (চূড়ান্ত পরিমাণ অ্যাডমিন কর্তৃক অনুমোদনপত্রে নির্ধারিত হয়)। এই সঞ্চয়ে বাৎসরিক লভ্যাংশ পাওয়া যায় এবং লোন সম্পূর্ণ পরিশোধের পর পুরো টাকা ফেরতযোগ্য; অ্যাপে ন্যূনতম ১০০ টাকা থেকে বিকাশ, নগদ, রকেট, ব্যাংক বা ক্যাশ এজেন্টের মাধ্যমে সঞ্চয় জমা দেওয়া যায়। গ্রাহকের ড্যাশবোর্ডে "আমার কার্ড (My Card)" সেকশনে একটি ডিজিটাল মাস্টারকার্ড Virtual Card থাকে, যেখানে ডকুমেন্ট ও আবেদন ফি জমা দিয়ে ভেরিফিকেশন সম্পন্ন হওয়ার পর গ্রাহকের নাম প্রদর্শিত হয়। লোন উত্তোলনের জন্য "উত্তোলন করুন / চালিয়ে যান" অপশনে নিজের ব্যাংকের নাম, শাখা, ১৩–১৭ ডিজিটের ব্যাংক অ্যাকাউন্ট নম্বর ও হিসাবধারীর নাম দিলে সাথে সাথে অফিশিয়াল Digital Cheque Book তৈরি হয় এবং নির্ধারিত সঞ্চয় জমা ও যাচাই শেষ হলে ব্যাংকের মাধ্যমে লোন গ্রহণ করা যায়।
- **পার্টনার ব্যাংক ও সাপোর্ট:** আমাদের অনুমোদিত ৫টি শীর্ষ পার্টনার ব্যাংক হলো—ডাচ-বাংলা ব্যাংক (DBBL - Rocket/BEFTN), ব্র্যাক ব্যাংক পিএলসি (BRAC Bank - NPSB Instant), ইসলামী ব্যাংক বাংলাদেশ (Islami Bank - CellFin/MFS), পূবালী ব্যাংক পিএলসি (Pubali Bank - Fast RTGS) এবং ইউনাইটেড কমার্শিয়াল ব্যাংক (UCB Bank - Upay/Instant)। সকল লেনদেন বাংলাদেশ ব্যাংকের টিয়ার-৪ সিকিউরিটি প্রটোকল ও ২৫৬-বিট SSL-সুরক্ষিত NPSB/BEFTN নেটওয়ার্কে পরিচালিত হয়। আমাদের ডিজিটাল অনলাইন সাপোর্ট ডেস্ক ২৪/৭ সক্রিয় থাকে এবং অ্যাপের "Help & Support" সেকশন থেকে সরাসরি বার্তা পাঠানো যায় (লোন যাচাই প্রক্রিয়ায় সাধারণত ২৪ থেকে ৪৮ ঘণ্টা সময় লাগে)।${customBlock}`;
}

function normalizePhone(raw?: string | null): string {
  if (!raw) return '';
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const norm = String(raw).replace(/[০-৯]/g, (d) => String(bn.indexOf(d)));
  let clean = norm.replace(/[^\d]/g, '');
  if (clean.startsWith('880') && clean.length >= 13) clean = clean.slice(3);
  if (!clean.startsWith('0') && clean.length === 10 && clean.startsWith('1')) clean = '0' + clean;
  return /^01[3-9]\d{8}$/.test(clean) ? clean : '';
}

export const VOICE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'getLoanRulesAndFees',
    description:
      'Calculates monthly EMI, total interest (4.5%), mandatory application fee (3390 or 6690 BDT), and official bKash/Nagad/Rocket numbers for a loan amount and tenure.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        amount: {
          type: Type.NUMBER,
          description: 'Loan principal amount in BDT between 10000 and 1000000',
        },
        tenureMonths: {
          type: Type.NUMBER,
          description: 'Repayment duration in months between 3 and 120',
        },
      },
    },
  },
  {
    name: 'lookupCustomerStatus',
    description:
      'Checks safe, non-sensitive loan application status, fee payment status, savings balance, and card verification status for the logged-in customer or a provided 11-digit Bangladeshi mobile number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phone: {
          type: Type.STRING,
          description: '11-digit Bangladeshi mobile number starting with 013-019',
        },
      },
    },
  },
  {
    name: 'requestHumanCallback',
    description:
      'Logs a human support callback request in the Admin Dashboard when a customer needs manual payment verification, complex assistance, or asks to speak to an officer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        callerName: { type: Type.STRING, description: 'Caller name if provided' },
        callerPhone: { type: Type.STRING, description: 'Caller 11-digit phone number' },
        topic: { type: Type.STRING, description: 'Short Bengali or English summary of the request' },
      },
      required: ['topic'],
    },
  },
  {
    name: 'saveCustomerMemoryNote',
    description:
      'Permanently saves key facts about the caller (name, phone, district, desired loan amount, interest confirmation, or concerns) into lifetime customer memory so future calls and messages never forget them.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerName: { type: Type.STRING, description: 'Customer name if mentioned' },
        callerPhone: { type: Type.STRING, description: 'Customer phone number if mentioned' },
        note: { type: Type.STRING, description: 'Concise Bengali memory fact to save permanently' },
      },
      required: ['note'],
    },
  },
];

export async function executeVoiceTool(
  name: string,
  args: Record<string, any>,
  context: { callId: string; userId?: string; callerPhone?: string; clientId?: string }
): Promise<Record<string, any>> {
  const db = await getDb();

  if (name === 'getLoanRulesAndFees') {
    const amount = Math.min(1000000, Math.max(10000, Number(args.amount || 100000)));
    const tenureMonths = Math.min(120, Math.max(3, Number(args.tenureMonths || 12)));
    const schedule = calculateLoanSchedule(amount, tenureMonths);
    const applicationFee = amount > 500000 ? 6690 : 3390;
    return {
      principalAmount: schedule.principalAmount,
      tenureMonths: schedule.tenureMonths,
      annualInterestRatePercent: schedule.interestRate,
      totalInterest: schedule.totalInterest,
      totalPayable: schedule.totalPayable,
      monthlyInstallment: schedule.monthlyInstallment,
      applicationFee,
      feePaymentChannels: {
        bkashPersonal: '01923759961',
        nagadPersonal: '01740075787',
        rocketPersonal: '01740075787',
        bankAccountLocked: '0021-8892045190 (লক করা, এখানে টাকা পাঠানো যাবে না)',
      },
      installmentWindow: 'পরের মাস থেকে প্রতি মাসের ০১ থেকে ১০ তারিখের মধ্যে',
    };
  }

  if (name === 'lookupCustomerStatus') {
    const phone = normalizePhone(args.phone) || normalizePhone(context.callerPhone);
    let targetUserId = context.userId || '';

    if (!targetUserId && phone) {
      const uRes = db.exec(`SELECT id FROM users WHERE phone = ? LIMIT 1`, [phone]);
      if (uRes.length > 0 && uRes[0].values.length > 0) {
        targetUserId = String(uRes[0].values[0][0]);
      }
    }

    if (!targetUserId) {
      return {
        found: false,
        message: 'এই মোবাইল নম্বরে কোনো নিবন্ধিত অ্যাকাউন্ট খুঁজে পাওয়া যায়নি। গ্রাহক অ্যাপ থেকে রেজিস্ট্রেশন করতে পারেন।',
      };
    }

    const profRes = db.exec(
      `SELECT u.phone, p.full_name, acc.account_number, acc.available_balance, acc.locked_savings_balance, acc.card_name_unlocked
       FROM users u
       LEFT JOIN customer_profiles p ON u.id = p.user_id
       LEFT JOIN accounts acc ON u.id = acc.user_id
       WHERE u.id = ? LIMIT 1`,
      [targetUserId]
    );

    const appRes = db.exec(
      `SELECT application_number, requested_amount, approved_amount, tenure_months, status, fee_payment_status, application_fee, savings_required
       FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`,
      [targetUserId]
    );

    const pRow = profRes[0]?.values?.[0];
    const aRow = appRes[0]?.values?.[0];

    return {
      found: true,
      customerName: pRow?.[1] || 'সম্মানিত গ্রাহক',
      maskedPhone: pRow?.[0] ? `${String(pRow[0]).slice(0, 3)}****${String(pRow[0]).slice(-3)}` : '',
      accountNumber: pRow?.[2] || 'নির্ধারিত নয়',
      cardBalance: Number(pRow?.[3] || 0),
      lockedSavingsBalance: Number(pRow?.[4] || 0),
      cardVerified: Boolean(pRow?.[5]),
      latestApplication: aRow
        ? {
            applicationNumber: aRow[0],
            requestedAmount: Number(aRow[1] || 0),
            approvedAmount: aRow[2] !== null ? Number(aRow[2]) : null,
            tenureMonths: Number(aRow[3] || 12),
            status: aRow[4],
            feePaymentStatus: aRow[5] || 'PENDING',
            applicationFee: Number(aRow[6] || 3390),
            savingsRequired: Number(aRow[7] || 0),
          }
        : null,
    };
  }

  if (name === 'requestHumanCallback') {
    const cleanPhone = normalizePhone(args.callerPhone) || normalizePhone(context.callerPhone) || String(args.callerPhone || '').trim();
    const callerName = String(args.callerName || '').trim() || 'ভয়েস কলার';
    const topic = String(args.topic || 'সাপোর্ট কলব্যাক অনুরোধ').trim();
    const now = new Date().toISOString();

    db.run(
      `UPDATE voice_calls
       SET caller_phone = COALESCE(NULLIF(?, ''), caller_phone),
           customer_name = COALESCE(NULLIF(?, ''), customer_name),
           status = 'CALLBACK_REQUESTED',
           callback_note = ?
       WHERE id = ?`,
      [cleanPhone, callerName, topic, context.callId]
    );
    saveLocalOnly();

    return {
      success: true,
      referenceId: context.callId,
      recordedPhone: cleanPhone || 'উল্লেখ করা হয়নি',
      recordedAt: now,
      message: 'কলব্যাক অনুরোধটি অ্যাডমিন প্যানেলে পাঠানো হয়েছে।',
    };
  }

  if (name === 'saveCustomerMemoryNote') {
    const note = String(args.note || '').trim();
    const cName = String(args.customerName || '').trim();
    const cPhone = normalizePhone(args.callerPhone) || context.callerPhone || '';
    await persistCustomerMemoryTurns({
      identity: {
        userId: context.userId,
        callerPhone: cPhone,
        clientId: context.clientId,
      },
      customerName: cName || undefined,
      extraNote: note,
    });
    return {
      success: true,
      saved: note,
      message: 'গ্রাহকের তথ্য স্থায়ী মেমোরিতে সংরক্ষণ করা হয়েছে।',
    };
  }

  return { error: `Unknown tool: ${name}` };
}

// =========================================================================
// Audio Transcoding Utilities for Telephony (G.711 Mu-Law 8kHz <-> PCM16)
// =========================================================================
function muLawSampleToPcm16(uVal: number): number {
  uVal = ~uVal & 0xff;
  const sign = uVal & 0x80;
  const exponent = (uVal >> 4) & 0x07;
  const mantissa = uVal & 0x0f;
  let sample = ((mantissa << 3) + 0x84) << exponent;
  sample -= 0x84;
  return sign !== 0 ? -sample : sample;
}

function pcm16ToMuLawSample(sample: number): number {
  const BIAS = 0x84;
  const CLIP = 32635;
  let sign = (sample >> 8) & 0x80;
  if (sign !== 0) sample = -sample;
  if (sample > CLIP) sample = CLIP;
  sample += BIAS;

  let exponent = 7;
  for (let expMask = 0x4000; (sample & expMask) === 0 && exponent > 0; exponent--, expMask >>= 1) {}
  const mantissa = (sample >> (exponent + 3)) & 0x0f;
  const uVal = ~(sign | (exponent << 4) | mantissa) & 0xff;
  return uVal;
}

// Decode Twilio 8kHz base64 mu-law -> 16kHz PCM16 base64 (2x linear upsample)
export function mulaw8kToPcm16kBase64(mulawBase64: string): string {
  const inBuf = Buffer.from(mulawBase64, 'base64');
  const outBuf = Buffer.alloc(inBuf.length * 4); // 2 samples out per 1 byte in * 2 bytes per sample
  for (let i = 0; i < inBuf.length; i++) {
    const s0 = muLawSampleToPcm16(inBuf[i]);
    const s1 = i + 1 < inBuf.length ? muLawSampleToPcm16(inBuf[i + 1]) : s0;
    const mid = (s0 + s1) >> 1;
    outBuf.writeInt16LE(s0, i * 4);
    outBuf.writeInt16LE(mid, i * 4 + 2);
  }
  return outBuf.toString('base64');
}

// Encode Gemini 24kHz PCM16 base64 -> Twilio 8kHz base64 mu-law (3x downsample)
export function pcm24kToMulaw8kBase64(pcmBase64: string): string {
  const inBuf = Buffer.from(pcmBase64, 'base64');
  const totalInSamples = Math.floor(inBuf.length / 2);
  const totalOutSamples = Math.floor(totalInSamples / 3);
  const outBuf = Buffer.alloc(totalOutSamples);
  for (let i = 0; i < totalOutSamples; i++) {
    const idx = i * 3;
    const s0 = inBuf.readInt16LE(idx * 2);
    const s1 = inBuf.readInt16LE((idx + 1) * 2);
    const s2 = inBuf.readInt16LE((idx + 2) * 2);
    const avg = Math.round((s0 + s1 + s2) / 3);
    outBuf[i] = pcm16ToMuLawSample(avg);
  }
  return outBuf.toString('base64');
}

// =========================================================================
// Live WebSocket Session Orchestrator (Browser Web Call + Telephony Stream)
// =========================================================================
export async function handleBrowserVoiceWebSocket(
  clientWs: WebSocket,
  options: { userId?: string; callerPhone?: string; callerName?: string; clientId?: string }
) {
  const callId = `vcall-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const startedAtMs = Date.now();
  const startedAtIso = new Date(startedAtMs).toISOString();
  const transcriptLines: string[] = [];
  const sessionTurns: MemoryTurn[] = [];
  let flushedTurnCount = 0;

  const sendJson = (payload: Record<string, any>) => {
    if (clientWs.readyState === 1) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  try {
    if (!process.env.GEMINI_API_KEY) {
      sendJson({
        type: 'error',
        error: 'সার্ভারে GEMINI_API_KEY কনফিগার করা নেই। AI Studio Secrets প্যানেল চেক করুন।',
      });
      clientWs.close();
      return;
    }

    const db = await getDb();
    const cfg = await getVoiceConfig();
    if (!cfg.enabled) {
      sendJson({
        type: 'error',
        error: 'কাস্টমার কেয়ার কল সেবাটি সাময়িকভাবে বন্ধ রাখা হয়েছে।',
      });
      clientWs.close();
      return;
    }

    // Resolve customer identity if userId provided
    let resolvedName = options.callerName || '';
    let resolvedPhone = normalizePhone(options.callerPhone);
    if (options.userId) {
      const uRow = db.exec(
        `SELECT u.phone, p.full_name FROM users u LEFT JOIN customer_profiles p ON u.id = p.user_id WHERE u.id = ? LIMIT 1`,
        [options.userId]
      )[0]?.values?.[0];
      if (uRow) {
        resolvedPhone = resolvedPhone || normalizePhone(String(uRow[0] || ''));
        resolvedName = resolvedName || String(uRow[1] || '');
      }
    }

    const lifetimeMemory = await loadCustomerLifetimeMemory({
      userId: options.userId,
      callerPhone: resolvedPhone,
      clientId: options.clientId,
    });
    if (!resolvedName && lifetimeMemory.customerName) resolvedName = lifetimeMemory.customerName;
    if (!resolvedPhone && lifetimeMemory.callerPhone) resolvedPhone = lifetimeMemory.callerPhone;

    db.run(
      `INSERT INTO voice_calls (id, caller_phone, customer_name, user_id, channel, status, duration_seconds, transcript_summary, created_at)
       VALUES (?, ?, ?, ?, 'WEB_CALL', 'ACTIVE', 0, '', ?)`,
      [callId, resolvedPhone || null, resolvedName || null, options.userId || null, startedAtIso]
    );
    saveLocalOnly();

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosed = false;

    const recordTurn = (speaker: 'user' | 'agent', text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const last = sessionTurns[sessionTurns.length - 1];
      if (last && last.speaker === speaker) {
        last.text = `${last.text} ${clean}`.trim();
      } else {
        sessionTurns.push({ speaker, text: clean, time: new Date().toISOString() });
      }
    };

    const flushMemoryToDb = async (summarizeNow = false) => {
      if (sessionTurns.length <= flushedTurnCount && !summarizeNow) return;
      const delta = sessionTurns.slice(flushedTurnCount);
      flushedTurnCount = sessionTurns.length;
      if (delta.length === 0 && !summarizeNow) return;
      await persistCustomerMemoryTurns({
        identity: {
          userId: options.userId,
          callerPhone: resolvedPhone,
          clientId: options.clientId,
        },
        customerName: resolvedName || undefined,
        newTurns: delta,
        summarizeNow,
      });
    };

    const persistCallEnd = async () => {
      try {
        await flushMemoryToDb(true);
        const dbEnd = await getDb();
        const durationSec = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
        const summary = transcriptLines.slice(-16).join('\n');
        dbEnd.run(
          `UPDATE voice_calls
           SET duration_seconds = ?,
               transcript_summary = COALESCE(NULLIF(?, ''), transcript_summary),
               status = CASE WHEN status = 'ACTIVE' THEN 'COMPLETED' ELSE status END,
               ended_at = ?
           WHERE id = ?`,
          [durationSec, summary, new Date().toISOString(), callId]
        );
        saveLocalOnly();
      } catch {}
    };

    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: cfg.voiceName || 'Kore' },
          },
        },
        contextWindowCompression: { slidingWindow: {} },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        tools: [{ functionDeclarations: VOICE_TOOL_DECLARATIONS }],
        systemInstruction: buildVoiceSystemInstruction(cfg, options.userId, lifetimeMemory),
      },
      callbacks: {
        onopen: () => {
          sendJson({
            type: 'ready',
            callId,
            agentName: cfg.agentName,
            voiceName: cfg.voiceName,
          });
        },
        onmessage: async (message: LiveServerMessage) => {
          const content = message.serverContent;

          if (content?.inputTranscription?.text) {
            const txt = content.inputTranscription.text.trim();
            if (txt) {
              transcriptLines.push(`গ্রাহক: ${txt}`);
              recordTurn('user', txt);
              sendJson({ type: 'transcript', speaker: 'user', text: txt });
            }
          }

          if (content?.outputTranscription?.text) {
            const txt = content.outputTranscription.text.trim();
            if (txt) {
              transcriptLines.push(`সারা: ${txt}`);
              recordTurn('agent', txt);
              sendJson({ type: 'transcript', speaker: 'agent', text: txt });
            }
          }

          if (content?.interrupted) {
            sendJson({ type: 'interrupted' });
          }

          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              sendJson({ type: 'audio', data: part.inlineData.data });
            }
          }

          if (content?.turnComplete) {
            sendJson({ type: 'turnComplete' });
            void flushMemoryToDb(false);
          }

          const functionCalls = message.toolCall?.functionCalls ?? [];
          if (functionCalls.length > 0 && session) {
            const responses = [];
            for (const call of functionCalls) {
              const result = await executeVoiceTool(
                call.name || '',
                (call.args as Record<string, any>) || {},
                { callId, userId: options.userId, callerPhone: resolvedPhone, clientId: options.clientId }
              );
              responses.push({
                id: call.id,
                name: call.name,
                response: result,
              });
            }
            session.sendToolResponse({ functionResponses: responses });
          }
        },
        onerror: (err: any) => {
          console.error('Gemini Live WS error:', err);
          sendJson({
            type: 'error',
            error: err?.message || 'ভয়েস কানেকশনে সাময়িক সমস্যা হয়েছে।',
          });
        },
        onclose: () => {
          if (!isClosed) {
            isClosed = true;
            void persistCallEnd();
            if (clientWs.readyState === 1) {
              sendJson({ type: 'ended' });
              clientWs.close();
            }
          }
        },
      },
    });

    // Restore recent prior turns + trigger natural welcome greeting
    try {
      const priorTurns = lifetimeMemory.recentTurns.slice(-8).map((t) => ({
        role: t.speaker === 'user' ? ('user' as const) : ('model' as const),
        parts: [{ text: t.text }],
      }));
      if (priorTurns.length > 0) {
        session.sendClientContent({
          turns: priorTurns,
          turnComplete: false,
        });
      }
      const greetingPrompt =
        priorTurns.length > 0 || lifetimeMemory.memorySummary
          ? 'গ্রাহক পুনরায় কল করেছেন। সংক্ষেপে সালাম দিয়ে স্বাগত জানাও এবং আগের কথোপকথন মনে রেখে সাহায্য করো।'
          : 'কলটি মাত্র সংযুক্ত হয়েছে। সংক্ষেপে গ্রাহককে সালাম দিয়ে স্বাগত জানাও।';
      session.sendClientContent({
        turns: [
          {
            role: 'user',
            parts: [{ text: greetingPrompt }],
          },
        ],
        turnComplete: true,
      });
    } catch {}

    clientWs.on('message', (raw) => {
      if (!session || isClosed) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'audio' && msg.data) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && msg.text) {
          const cleanTxt = String(msg.text).trim();
          transcriptLines.push(`গ্রাহক: ${cleanTxt}`);
          recordTurn('user', cleanTxt);
          void flushMemoryToDb(false);
          session.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: cleanTxt }] }],
            turnComplete: true,
          });
        } else if (msg.type === 'end') {
          isClosed = true;
          void persistCallEnd();
          try { session.close(); } catch {}
          clientWs.close();
        }
      } catch {}
    });

    clientWs.on('close', () => {
      if (!isClosed) {
        isClosed = true;
        void persistCallEnd();
        try { session?.close(); } catch {}
      }
    });
  } catch (err: any) {
    console.error('Failed to start voice session:', err);
    sendJson({
      type: 'error',
      error: err?.message || 'কাস্টমার কেয়ার কল চালু করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    });
    try { clientWs.close(); } catch {}
  }
}

export async function askVoiceTextWithMemory(params: {
  question: string;
  userId?: string;
  callerPhone?: string;
  clientId?: string;
  clientHistory?: Array<{ speaker: string; text: string }>;
}): Promise<string> {
  const cfg = await getVoiceConfig();
  const memory = await loadCustomerLifetimeMemory({
    userId: params.userId,
    callerPhone: params.callerPhone,
    clientId: params.clientId,
  });

  const combinedTurns =
    memory.recentTurns.length > 0
      ? memory.recentTurns
      : (params.clientHistory || [])
          .filter((h) => h && typeof h.text === 'string' && h.text.trim())
          .map((h) => ({
            speaker: h.speaker === 'user' ? ('user' as const) : ('agent' as const),
            text: h.text.trim(),
            time: new Date().toISOString(),
          }));

  const chatHistory = combinedTurns.slice(-14).map((t) => ({
    role: t.speaker === 'user' ? ('user' as const) : ('model' as const),
    parts: [{ text: t.text }],
  }));

  const chat = textAi.chats.create({
    model: 'gemini-4-hydrogen',
    config: {
      systemInstruction: buildVoiceSystemInstruction(cfg, params.userId, memory),
    },
    history: chatHistory,
  });

  const response = await chat.sendMessage({ message: params.question });
  const answer = (response.text || 'দুঃখিত, এই মুহূর্তে উত্তর তৈরি করা যায়নি।').trim();

  const now = new Date().toISOString();
  await persistCustomerMemoryTurns({
    identity: {
      userId: params.userId,
      callerPhone: params.callerPhone,
      clientId: params.clientId,
    },
    newTurns: [
      { speaker: 'user', text: params.question, time: now },
      { speaker: 'agent', text: answer, time: now },
    ],
  });

  return answer;
}

export async function handleTelephonyWebSocket(clientWs: WebSocket) {
  const callId = `tel-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const startedAtMs = Date.now();
  const startedAtIso = new Date(startedAtMs).toISOString();
  const transcriptLines: string[] = [];
  let streamSid = '';
  let callerPhone = '';
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let isClosed = false;

  const persistEnd = async () => {
    try {
      const db = await getDb();
      const dur = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
      db.run(
        `UPDATE voice_calls SET duration_seconds = ?, transcript_summary = ?, status = CASE WHEN status = 'ACTIVE' THEN 'COMPLETED' ELSE status END, ended_at = ? WHERE id = ?`,
        [dur, transcriptLines.slice(-16).join('\n'), new Date().toISOString(), callId]
      );
      saveLocalOnly();
    } catch {}
  };

  try {
    const db = await getDb();
    const cfg = await getVoiceConfig();

    db.run(
      `INSERT INTO voice_calls (id, caller_phone, customer_name, channel, status, duration_seconds, transcript_summary, created_at)
       VALUES (?, ?, 'ফোন কলার', 'TELEPHONY_WEBHOOK', 'ACTIVE', 0, '', ?)`,
      [callId, callerPhone || null, startedAtIso]
    );
    saveLocalOnly();

    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: cfg.voiceName || 'Kore' },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        tools: [{ functionDeclarations: VOICE_TOOL_DECLARATIONS }],
        systemInstruction: buildVoiceSystemInstruction(cfg),
      },
      callbacks: {
        onmessage: async (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            transcriptLines.push(`গ্রাহক: ${content.inputTranscription.text.trim()}`);
          }
          if (content?.outputTranscription?.text) {
            transcriptLines.push(`এজেন্ট: ${content.outputTranscription.text.trim()}`);
          }
          if (content?.interrupted && streamSid && clientWs.readyState === 1) {
            clientWs.send(JSON.stringify({ event: 'clear', streamSid }));
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data && streamSid && clientWs.readyState === 1) {
              const payload = pcm24kToMulaw8kBase64(part.inlineData.data);
              clientWs.send(
                JSON.stringify({
                  event: 'media',
                  streamSid,
                  media: { payload },
                })
              );
            }
          }
          const functionCalls = message.toolCall?.functionCalls ?? [];
          if (functionCalls.length > 0 && session) {
            const responses = [];
            for (const call of functionCalls) {
              const result = await executeVoiceTool(
                call.name || '',
                (call.args as Record<string, any>) || {},
                { callId, callerPhone }
              );
              responses.push({ id: call.id, name: call.name, response: result });
            }
            session.sendToolResponse({ functionResponses: responses });
          }
        },
        onclose: () => {
          if (!isClosed) {
            isClosed = true;
            persistEnd();
          }
        },
      },
    });

    clientWs.on('message', async (raw) => {
      if (!session || isClosed) return;
      try {
        const evt = JSON.parse(raw.toString());
        if (evt.event === 'start') {
          streamSid = evt.start?.streamSid || '';
          callerPhone = evt.start?.customParameters?.from || evt.start?.callSid || '';
          if (callerPhone) {
            const dbStart = await getDb();
            dbStart.run(`UPDATE voice_calls SET caller_phone = ? WHERE id = ?`, [callerPhone, callId]);
            saveLocalOnly();
          }
          session.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: 'ফোন কল সংযুক্ত হয়েছে। সংক্ষেপে সালাম দিয়ে স্বাগত জানাও।' }] }],
            turnComplete: true,
          });
        } else if (evt.event === 'media' && evt.media?.payload) {
          const pcmBase64 = mulaw8kToPcm16kBase64(evt.media.payload);
          session.sendRealtimeInput({
            audio: { data: pcmBase64, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (evt.event === 'stop') {
          isClosed = true;
          persistEnd();
          try { session.close(); } catch {}
          clientWs.close();
        }
      } catch {}
    });

    clientWs.on('close', () => {
      if (!isClosed) {
        isClosed = true;
        persistEnd();
        try { session?.close(); } catch {}
      }
    });
  } catch (err) {
    console.error('Telephony WS error:', err);
    try { clientWs.close(); } catch {}
  }
}
