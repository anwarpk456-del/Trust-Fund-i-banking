import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  FileText,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  RotateCcw,
  X,
  ShieldCheck
} from 'lucide-react';
import { Transaction } from '../../types';

export const TransactionsScreen: React.FC = () => {
  const { t, language, formatTaka } = useLanguage();
  const { user } = useAuth();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterDirection, setFilterDirection] = useState<'ALL' | 'CREDIT' | 'DEBIT'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  useEffect(() => {
    let mounted = true;
    api.getTransactions()
      .then(res => {
        if (mounted) setTransactions(res.transactions || []);
      })
      .catch(console.error)
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const filtered = transactions.filter(t => {
    if (filterDirection !== 'ALL' && t.direction !== filterDirection) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        t.reference.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="max-w-2xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('transactionsTitle')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {language === 'bn' ? 'অপরিবর্তনীয় ডিজিটাল পাসবই বিবরণী' : 'Immutable digital passbook ledger'}
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reference or description..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-emerald-600 outline-none"
          />
        </div>

        {/* Direction Segmented Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-200/60 rounded-xl">
          <button
            onClick={() => setFilterDirection('ALL')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
              filterDirection === 'ALL'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('all')}
          </button>
          <button
            onClick={() => setFilterDirection('CREDIT')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
              filterDirection === 'CREDIT'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('credits')}
          </button>
          <button
            onClick={() => setFilterDirection('DEBIT')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
              filterDirection === 'DEBIT'
                ? 'bg-white text-rose-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('debits')}
          </button>
        </div>
      </div>

      {/* Transactions List */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading ledger...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No transactions match your search.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((tx) => {
              const isCredit = tx.direction === 'CREDIT';
              const isReversed = tx.status === 'REVERSED';

              return (
                <div
                  key={tx.id}
                  onClick={() => setSelectedTx(tx)}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 transition cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isReversed
                          ? 'bg-slate-100 text-slate-500'
                          : isCredit
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {isReversed ? (
                        <RotateCcw className="w-5 h-5" />
                      ) : isCredit ? (
                        <ArrowDownLeft className="w-5 h-5" />
                      ) : (
                        <ArrowUpRight className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 leading-snug">
                        {tx.description}
                      </p>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1 font-mono">
                        <span className="font-semibold text-slate-600">{tx.reference}</span>
                        <span>•</span>
                        <span>{new Date(tx.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold ${
                        isReversed
                          ? 'text-slate-400 line-through'
                          : isCredit
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {isCredit ? '+' : '-'}{formatTaka(tx.amount)}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Bal: {formatTaka(tx.balanceAfter)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Screen 17: Transaction Details Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl relative text-slate-900 animate-in fade-in zoom-in duration-150">
            <button
              onClick={() => setSelectedTx(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-4 text-slate-700 mx-auto">
              <ShieldCheck className="w-6 h-6 text-emerald-700" />
            </div>

            <h3 className="text-center text-lg font-bold text-slate-900">
              {t('txDetails')}
            </h3>
            <p className="text-center font-mono text-xs font-bold text-slate-400 mt-0.5 mb-4">
              {selectedTx.reference}
            </p>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center mb-4">
              <span className="text-[10px] uppercase font-bold text-slate-400">
                Amount
              </span>
              <p
                className={`text-2xl font-extrabold mt-0.5 ${
                  selectedTx.direction === 'CREDIT' ? 'text-emerald-800' : 'text-slate-900'
                }`}
              >
                {selectedTx.direction === 'CREDIT' ? '+' : '-'}{formatTaka(selectedTx.amount)}
              </p>
              <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                {selectedTx.status}
              </span>
            </div>

            <div className="space-y-2 text-xs text-slate-600 divide-y divide-slate-100">
              <div className="flex justify-between pt-1">
                <span className="text-slate-400">Direction:</span>
                <strong className="text-slate-800">{selectedTx.direction}</strong>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-400">Type:</span>
                <span className="font-semibold text-slate-800">{selectedTx.type}</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-400">Source:</span>
                <span className="font-mono text-slate-800">{selectedTx.source}</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-400">Balance After:</span>
                <strong className="text-emerald-800 font-bold">{formatTaka(selectedTx.balanceAfter)}</strong>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-400">Timestamp:</span>
                <span className="font-mono text-slate-700">{new Date(selectedTx.createdAt).toLocaleString()}</span>
              </div>
            </div>

            <div className="mt-6">
              <button
                onClick={() => setSelectedTx(null)}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
