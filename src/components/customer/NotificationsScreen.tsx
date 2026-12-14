import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Bell, CheckCheck, ArrowLeft, Clock } from 'lucide-react';
import { NotificationItem } from '../../types';

interface NotificationsScreenProps {
  onBack: () => void;
  onNavigate: (screen: string) => void;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({ onBack, onNavigate }) => {
  const { t, language } = useLanguage();
  const { refreshUserData } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await api.markNotificationsRead();
      await loadNotifications();
      await refreshUserData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleItemClick = async (notif: NotificationItem) => {
    try {
      if (!notif.isRead) {
        await api.markNotificationsRead(notif.id);
        await loadNotifications();
        await refreshUserData();
      }
      if (notif.link) {
        const dest = notif.link.replace('/', '');
        onNavigate(dest);
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
        </button>

        {notifications.some(n => !n.isRead) && (
          <button
            onClick={handleMarkAllRead}
            className="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>{t('markAllRead')}</span>
          </button>
        )}
      </div>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('notificationsTitle')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {language === 'bn' ? 'আপনার একাউন্টের সকল জরুরি বার্তা' : 'Important updates regarding your loan and savings'}
        </p>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-2">
            <Bell className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs">{t('noNotifications')}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.map((item) => {
              const title = language === 'bn' && item.titleBn ? item.titleBn : item.title;
              const msg = language === 'bn' && item.messageBn ? item.messageBn : item.message;

              return (
                <div
                  key={item.id}
                  onClick={() => handleItemClick(item)}
                  className={`p-4 flex items-start gap-3 transition cursor-pointer ${
                    item.isRead ? 'bg-white hover:bg-slate-50' : 'bg-emerald-50/40 hover:bg-emerald-50/70'
                  }`}
                >
                  <div
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      item.isRead ? 'bg-transparent' : 'bg-emerald-600'
                    }`}
                  />
                  <div className="flex-1">
                    <p className={`text-xs ${item.isRead ? 'font-semibold text-slate-800' : 'font-extrabold text-slate-950'}`}>
                      {title}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{msg}</p>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-2 font-mono">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(item.createdAt).toLocaleString()}</span>
                    </div>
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
