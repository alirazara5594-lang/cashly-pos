import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bell,
  AlertTriangle,
  Clock,
  BarChart3,
  TrendingUp,
  CheckCheck,
  Trash2,
  X
} from 'lucide-react';
import { getApiErrorMessage, posApi } from '../services/api';

interface Alert {
  id: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  isRead: boolean;
  isDismissed: boolean;
  createdAt: string;
}

const alertIconMap: Record<string, React.ElementType> = {
  low_stock: AlertTriangle,
  shift_reminder: Clock,
  daily_summary: BarChart3,
  unusual_sales: TrendingUp,
};

const severityClasses: Record<string, string> = {
  critical: 'text-red-400 bg-red-950 border-red-800',
  warning: 'text-amber-400 bg-amber-950 border-amber-800',
  info: 'text-teal-400 bg-teal-950 border-teal-800',
};

const severityDot: Record<string, string> = {
  critical: 'bg-red-400',
  warning: 'bg-amber-400',
  info: 'bg-teal-400',
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const AlertsBell: React.FC = () => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  const fetchAlerts = useCallback(async () => {
    try {
      const data = await posApi.getAlerts();
      setAlerts(Array.isArray(data) ? data : []);
    } catch {
      // silently ignore
    }
  }, []);

  const generateAndFetch = useCallback(async () => {
    setLoading(true);
    try {
      await posApi.generateAlerts();
      await fetchAlerts();
    } catch {
      await fetchAlerts();
    } finally {
      setLoading(false);
    }
  }, [fetchAlerts]);

  useEffect(() => {
    const initial = window.setTimeout(generateAndFetch, 0);
    const interval = window.setInterval(fetchAlerts, 30000);
    return () => { window.clearTimeout(initial); window.clearInterval(interval); };
  }, [generateAndFetch, fetchAlerts]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const unreadCount = alerts.filter((a) => !a.isRead && !a.isDismissed).length;
  const visibleAlerts = alerts.filter((a) => !a.isDismissed).slice(0, 20);

  const handleMarkRead = async (id: string) => {
    setActionError('');
    try {
      await posApi.markAlertRead(id);
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isRead: true } : a))
      );
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Could not mark the alert as read.'));
      void fetchAlerts();
    }
  };

  const handleDismiss = async (id: string) => {
    setActionError('');
    try {
      await posApi.dismissAlert(id);
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isDismissed: true } : a))
      );
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Could not dismiss the alert.'));
      void fetchAlerts();
    }
  };

  const handleMarkAllRead = async () => {
    setActionError('');
    try {
      const unread = alerts.filter((a) => !a.isRead && !a.isDismissed);
      await Promise.all(unread.map((a) => posApi.markAlertRead(a.id)));
      setAlerts((prev) =>
        prev.map((a) => (!a.isDismissed ? { ...a, isRead: true } : a))
      );
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Could not mark every alert as read.'));
      void fetchAlerts();
    }
  };

  const handleDismissAll = async () => {
    setActionError('');
    try {
      await posApi.dismissAllAlerts();
      setAlerts((prev) =>
        prev.map((a) => (!a.isDismissed ? { ...a, isDismissed: true } : a))
      );
    } catch (error) {
      setActionError(getApiErrorMessage(error, 'Could not dismiss all alerts.'));
      void fetchAlerts();
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="relative h-9 w-9 inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        title="Smart Alerts"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-bold ring-2 ring-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-h-[70vh] bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-500" />
              <span className="text-sm font-bold text-slate-900">Smart Alerts</span>
              {unreadCount > 0 && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-teal-500 text-white">
                  {unreadCount}
                </span>
              )}
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {actionError && <p role="alert" className="px-3 py-2 text-xs text-rose-700">{actionError}</p>}
          {visibleAlerts.length > 0 && (
            <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-100">
              <button
                onClick={handleMarkAllRead}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-teal-600 hover:bg-teal-50 transition cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" />
                Mark all read
              </button>
              <button
                onClick={handleDismissAll}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-slate-500 hover:bg-slate-100 transition cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Dismiss all
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {loading && visibleAlerts.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-slate-500 text-xs">
                <div className="w-4 h-4 border-2 border-teal-500 border-t-transparent rounded-full animate-spin mr-2" />
                Loading alerts...
              </div>
            ) : visibleAlerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                <Bell className="w-8 h-8 mb-2 opacity-30" />
                <span className="text-xs font-medium">No alerts</span>
                <span className="text-[10px] mt-0.5">All caught up!</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleAlerts.map((alert) => {
                  const Icon = alertIconMap[alert.type] || Bell;
                  const sevClass = severityClasses[alert.severity] || severityClasses.info;
                  const dotClass = severityDot[alert.severity] || severityDot.info;
                  return (
                    <div
                      key={alert.id}
                      className={`px-4 py-3 hover:bg-slate-50 transition cursor-pointer ${
                        !alert.isRead ? 'bg-teal-50/50' : ''
                      }`}
                      onClick={() => !alert.isRead && handleMarkRead(alert.id)}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className={`mt-0.5 p-1.5 rounded-lg border ${sevClass}`}>
                          <Icon className="w-3 h-3" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs font-bold ${!alert.isRead ? 'text-slate-900' : 'text-slate-600'}`}>
                              {alert.title}
                            </span>
                            {!alert.isRead && (
                              <span className={`w-1.5 h-1.5 rounded-full ${dotClass} shrink-0`} />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                            {alert.message}
                          </p>
                          <span className="text-[9px] text-slate-600 mt-1 block">
                            {timeAgo(alert.createdAt)}
                          </span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDismiss(alert.id);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-slate-600 transition cursor-pointer shrink-0"
                          title="Dismiss"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
