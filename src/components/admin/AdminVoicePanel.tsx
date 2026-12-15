import React, { useState, useEffect, useCallback } from 'react';
import {
  PhoneCall,
  Copy,
  Check,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Link2,
  Phone,
  Volume2,
  Clock,
  MessageSquare,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface VoiceSettings {
  enabled: boolean;
  agentName: string;
  voiceName: string;
  greeting: string;
  customInstructions: string;
  hotlineNumber: string;
  autoAnswer: boolean;
}

interface VoiceCallRecord {
  id: string;
  callerPhone: string;
  customerName: string;
  userId: string | null;
  channel: string;
  status: string;
  durationSeconds: number;
  transcriptSummary: string;
  callbackNote: string;
  resolved: boolean;
  createdAt: string;
  endedAt: string | null;
}

const VOICE_OPTIONS = [
  { id: 'Kore', label: 'Kore — শান্ত ও আন্তরিক নারী কণ্ঠ (প্রস্তাবিত)' },
  { id: 'Aoede', label: 'Aoede — স্পষ্ট ও প্রফেশনাল নারী কণ্ঠ' },
  { id: 'Leda', label: 'Leda — কোমল ও বন্ধুত্বপূর্ণ নারী কণ্ঠ' },
  { id: 'Zephyr', label: 'Zephyr — স্বাভাবিক কথোপকথন কণ্ঠ' },
  { id: 'Puck', label: 'Puck — প্রাণবন্ত পুরুষ কণ্ঠ' },
  { id: 'Charon', label: 'Charon — গম্ভীর ও আস্থাশীল পুরুষ কণ্ঠ' },
];

export const AdminVoicePanel: React.FC = () => {
  const [settings, setSettings] = useState<VoiceSettings>({
    enabled: true,
    agentName: 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)',
    voiceName: 'Kore',
    greeting: 'আসসালামু আলাইকুম, Trust Fund i-Banking-এ স্বাগতম। আমি কীভাবে আপনাকে সাহায্য করতে পারি?',
    customInstructions: '',
    hotlineNumber: '',
    autoAnswer: true,
  });
  const [calls, setCalls] = useState<VoiceCallRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAdvancedTelephony, setShowAdvancedTelephony] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const wsProto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = typeof window !== 'undefined' ? window.location.host : '';

  const directCallLink = `${origin}/trust-fund-customer-care`;
  const fbReadyCaption = `Trust Fund i-Banking Customer Care — সহজ কিস্তি (৪.৫% সুদ) ও দ্রুত ঋণের তথ্য জানতে এখনই সরাসরি ফ্রি কল করুন:\n📞 সরাসরি কল লিংক: ${directCallLink}`;
  const telephonyWebhookUrl = `${origin}/api/voice/webhook`;
  const telephonyStreamUrl = `${wsProto}//${host}/ws/voice-telephony`;

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/voice/admin/summary');
      const data = await res.json();
      if (res.ok) {
        const cfg = data.config || data.settings;
        if (cfg) {
          setSettings({
            enabled: Boolean(cfg.enabled),
            agentName: cfg.agentName || 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)',
            voiceName: cfg.voiceName || 'Kore',
            greeting: cfg.greeting || '',
            customInstructions: cfg.customInstructions || '',
            hotlineNumber: cfg.hotlineNumber || '',
            autoAnswer: Boolean(cfg.autoAnswer),
          });
        }
        const list = data.calls || data.recentCalls;
        if (Array.isArray(list)) setCalls(list);
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'কাস্টমার কেয়ার সেটিংস ও কল লগ লোড করা যায়নি।' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/voice/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'সেটিংস সেভ করা যায়নি');
      setStatusMsg({ type: 'success', text: 'কাস্টমার কেয়ার সেটিংস সফলভাবে সংরক্ষণ হয়েছে।' });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'সেটিংস সেভ ব্যর্থ হয়েছে।' });
    } finally {
      setSaving(false);
    }
  };

  const handleResolveCall = async (callId: string) => {
    setResolvingId(callId);
    try {
      const res = await fetch(`/api/voice/admin/calls/${callId}/resolve`, {
        method: 'POST',
      });
      if (res.ok) {
        setCalls((prev) =>
          prev.map((c) => (c.id === callId ? { ...c, resolved: true, status: 'RESOLVED' } : c))
        );
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'কলব্যাক স্ট্যাটাস আপডেট করা যায়নি।' });
    } finally {
      setResolvingId(null);
    }
  };

  const formatDuration = (sec: number) => {
    const s = Number(sec) || 0;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}মি ${rem}সে`;
  };

  const formatDate = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('bn-BD', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return String(iso);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-emerald-400" />
            <span>কাস্টমার কেয়ার কল সেন্টার (Twilio/বিদেশি সার্ভিস ছাড়াই)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            নিজস্ব ফ্রি ইন্টারনেট কল লিংক, ফেসবুক অ্যাড ক্যাপশন, বাংলাদেশি হটলাইন নম্বর ও কলব্যাক তালিকা এখান থেকে নিয়ন্ত্রণ করুন
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-trustfund-voice-agent'))}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4" />
            <span>কাস্টমার কেয়ার টেস্ট করুন</span>
          </button>
          <button
            type="button"
            onClick={loadSummary}
            disabled={loading}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>রিফ্রেশ</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
              : 'bg-rose-950/60 border-rose-700 text-rose-300'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Primary Cards: Free Web/Facebook Call Link + Bangladeshi Hotline/Callback */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1: Direct Website & Facebook Call Link */}
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Link2 className="w-4 h-4" />
            <span>১. ফেসবুক অ্যাড ও ওয়েবসাইট কল লিংক (১০০% ফ্রি)</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            আপনার ফেসবুক পেজ, অ্যাডের &quot;Learn More / Call Now&quot; বাটন অথবা মেসেঞ্জার অটো-রিপ্লাইতে নিচের লিংকটি দিন। কোনো থার্ড-পার্টি ফি ছাড়াই গ্রাহক এক ক্লিকে ফোনের মতো রিং বেজে সরাসরি কাস্টমার কেয়ারের সাথে কথা বলতে পারবেন:
          </p>
          <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2.5">
            <code className="flex-1 text-xs font-mono text-emerald-300 truncate">{directCallLink}</code>
            <button
              type="button"
              onClick={() => handleCopy('call-link', directCallLink)}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              {copiedKey === 'call-link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'call-link' ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400">ফেসবুক পোস্ট/অ্যাডে সরাসরি দেওয়ার জন্য রেডি ক্যাপশন:</span>
            <button
              type="button"
              onClick={() => handleCopy('fb-caption', fbReadyCaption)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              {copiedKey === 'fb-caption' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === 'fb-caption' ? 'কপি হয়েছে' : 'ফেসবুক ক্যাপশন কপি'}</span>
            </button>
          </div>
        </div>

        {/* Card 2: Bangladeshi Mobile / Hotline & Callback Workflow */}
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-teal-400 text-xs font-bold uppercase tracking-wider">
            <Phone className="w-4 h-4" />
            <span>২. আপনার নিজস্ব বাংলাদেশি মোবাইল / হটলাইন নম্বর</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            সাধারণ মোবাইল ডায়ালপ্যাড থেকে কেউ কল করতে চাইলে নিচের ফর্মের <strong>&quot;অফিশিয়াল হটলাইন নম্বর&quot;</strong> ঘরে আপনার নিজের বাংলাদেশি সিম বা অফিস নম্বর (যেমন <code className="text-teal-300">01XXXXXXXXX</code>) বসিয়ে সেভ করুন। কাস্টমার কেয়ার ডায়ালারে গ্রাহক সরাসরি ডায়াল বাটন দেখতে পাবেন এবং কলব্যাক অনুরোধ পাঠালে নিচে জমা হবে।
          </p>
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-300 space-y-1">
            <p>
              <strong>বর্তমান প্রদর্শিত হটলাইন:</strong>{' '}
              <span className="font-mono text-emerald-300">
                {settings.hotlineNumber || 'সেট করা হয়নি (শুধু অনলাইন সরাসরি কল চালু আছে)'}
              </span>
            </p>
            <p className="text-slate-400">
              টিপস: ফেসবুক পেজে &quot;Call Now&quot; বাটনে আপনার এই সিম নম্বর এবং অ্যাডের লিংকে ওপরের ফ্রি অনলাইন কল লিংক ব্যবহার করলে দুই দিক থেকেই কাস্টমার পাবেন।
            </p>
          </div>
        </div>
      </div>

      {/* Voice Settings Form */}
      <form onSubmit={handleSaveSettings} className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white">কাস্টমার কেয়ার কনফিগারেশন</h3>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
              />
              <span>কাস্টমার কেয়ার কল সক্রিয়</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoAnswer}
                onChange={(e) => setSettings((s) => ({ ...s, autoAnswer: e.target.checked }))}
                className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
              />
              <span>অটো-অ্যানসার ও স্বাগতম</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-300 mb-1.5">প্রদর্শিত ডেস্কে নাম</label>
            <input
              type="text"
              value={settings.agentName}
              onChange={(e) => setSettings((s) => ({ ...s, agentName: e.target.value }))}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:border-emerald-500 outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1.5">কণ্ঠস্বর পছন্দ করুন</label>
            <select
              value={settings.voiceName}
              onChange={(e) => setSettings((s) => ({ ...s, voiceName: e.target.value }))}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:border-emerald-500 outline-none"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1.5">অফিশিয়াল হটলাইন নম্বর (বাংলাদেশি সিম/অফিস)</label>
            <input
              type="tel"
              value={settings.hotlineNumber}
              onChange={(e) => setSettings((s) => ({ ...s, hotlineNumber: e.target.value }))}
              placeholder="যেমন: 017XXXXXXXX"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:border-emerald-500 outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-300 mb-1.5">কল রিসিভ করার প্রথম স্বাগতম বার্তা</label>
            <textarea
              rows={2}
              value={settings.greeting}
              onChange={(e) => setSettings((s) => ({ ...s, greeting: e.target.value }))}
              className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:border-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-300 mb-1.5">অতিরিক্ত বিজনেস নির্দেশনা (ঐচ্ছিক)</label>
            <textarea
              rows={2}
              value={settings.customInstructions}
              onChange={(e) => setSettings((s) => ({ ...s, customInstructions: e.target.value }))}
              placeholder="যেমন: অফিস সময়, ঈদের ছুটি বা বিশেষ কোনো নির্দেশনা এখানে লিখুন..."
              className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-white focus:border-emerald-500 outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সেভ করুন'}</span>
          </button>
        </div>
      </form>

      {/* Collapsible Optional Local IPTSP / External Telephony Section */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvancedTelephony((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-bold text-slate-300 hover:bg-slate-900 transition cursor-pointer"
        >
          <span>উন্নত সেটআপ: ভবিষ্যতে কোনো বাংলাদেশি IPTSP (096...) বা SIP/Webhook গেটওয়ে যুক্ত করতে চাইলে (ঐচ্ছিক)</span>
          {showAdvancedTelephony ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showAdvancedTelephony && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-800 space-y-2.5 text-xs">
            <p className="text-slate-400">
              স্বাভাবিক ওয়েব ও ফেসবুক কলের জন্য নিচের লিংকগুলোর কোনো প্রয়োজন নেই। শুধুমাত্র কোনো আলাদা SIP/VoIP গেটওয়ে কানেক্ট করলে এগুলো ব্যবহার করবেন:
            </p>
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2">
              <span className="text-[10px] font-bold text-slate-400 px-1.5 shrink-0">Webhook:</span>
              <code className="flex-1 text-[11px] font-mono text-amber-300 truncate">{telephonyWebhookUrl}</code>
              <button
                type="button"
                onClick={() => handleCopy('webhook', telephonyWebhookUrl)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedKey === 'webhook' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>কপি</span>
              </button>
            </div>
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2">
              <span className="text-[10px] font-bold text-slate-400 px-1.5 shrink-0">Stream:</span>
              <code className="flex-1 text-[11px] font-mono text-slate-300 truncate">{telephonyStreamUrl}</code>
              <button
                type="button"
                onClick={() => handleCopy('stream', telephonyStreamUrl)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedKey === 'stream' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>কপি</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Call Logs & Callback Requests */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">সাম্প্রতিক কল ও কলব্যাক অনুরোধ ({calls.length})</h3>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">কল ইতিহাস লোড হচ্ছে...</div>
        ) : calls.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            এখনো কোনো কাস্টমার কেয়ার কল বা কলব্যাক অনুরোধ জমা হয়নি। গ্রাহক কল করলে এখানে সম্পূর্ণ সারাংশ দেখা যাবে।
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {calls.map((call) => {
              const isCallback = call.channel === 'CALLBACK_FORM' || call.channel === 'CALLBACK_REQUEST' || Boolean(call.callbackNote);
              return (
                <div key={call.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white">
                        {call.customerName || 'অতিথি গ্রাহক'}
                      </span>
                      {call.callerPhone && call.callerPhone !== '—' && (
                        <span className="font-mono text-emerald-300 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded">
                          {call.callerPhone}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-semibold">
                        {call.channel === 'TELEPHONY_WEBHOOK' || call.channel === 'TELEPHONY'
                          ? 'ফোন কল'
                          : call.channel === 'CALLBACK_FORM' || call.channel === 'CALLBACK_REQUEST'
                          ? 'কলব্যাক'
                          : 'ওয়েব কল'}
                      </span>
                      <span className="text-slate-400 inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3 h-3" />
                        {formatDuration(call.durationSeconds)}
                      </span>
                      <span className="text-slate-500">{formatDate(call.createdAt)}</span>
                    </div>

                    {call.callbackNote && (
                      <p className="text-amber-300 bg-amber-950/30 border border-amber-800/40 rounded-lg px-2.5 py-1.5">
                        <strong>নোট:</strong> {call.callbackNote}
                      </p>
                    )}

                    {call.transcriptSummary && (
                      <p className="text-slate-400 leading-relaxed line-clamp-3">
                        {call.transcriptSummary}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {call.resolved ? (
                      <span className="px-3 py-1.5 rounded-lg bg-emerald-950/70 border border-emerald-700/60 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>সমাধান হয়েছে</span>
                      </span>
                    ) : isCallback || call.status !== 'COMPLETED' ? (
                      <button
                        type="button"
                        onClick={() => handleResolveCall(call.id)}
                        disabled={resolvingId === call.id}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        {resolvingId === call.id ? 'আপডেট হচ্ছে...' : 'সমাধান হয়েছে'}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-slate-400 text-[11px]">
                        সম্পন্ন
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
