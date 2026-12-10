import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { Notification } from '@/types';

export function useNotifications() {
  const { profile } = useAuth();
  const profileId = profile?.id;

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [latestNotification, setLatestNotification] = useState<Notification | null>(null);

  const clearLatestNotification = useCallback(() => {
    setLatestNotification(null);
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!profileId) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    const [notifsRes, countRes] = await Promise.all([
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', profileId)
        .order('created_at', { ascending: false })
        .limit(30),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profileId)
        .eq('is_read', false),
    ]);

    setNotifications((notifsRes.data as Notification[]) || []);
    setUnreadCount(countRes.count || 0);
    setLoading(false);
  }, [profileId]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // اشتراك لحظي فوري (Realtime) مع إطلاق التنبيه المنبثق
  useEffect(() => {
    if (!profileId) return;

    const channel = supabase
      .channel(`realtime-notifications-${profileId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profileId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newNotif = payload.new as Notification;
            setNotifications((prev) => {
              if (prev.some((n) => n.id === newNotif.id)) return prev;
              return [newNotif, ...prev].slice(0, 30);
            });
            if (!newNotif.is_read) {
              setUnreadCount((prev) => prev + 1);
              setLatestNotification(newNotif);

              // تنبيه صوتي خفيف داخل المتصفح عند وصول طلب شركة أو تحديث حالة طلب
              try {
                const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
                if (AudioCtx) {
                  const ctx = new AudioCtx();
                  const osc = ctx.createOscillator();
                  const gain = ctx.createGain();
                  osc.type = 'sine';
                  osc.frequency.setValueAtTime(880, ctx.currentTime);
                  gain.gain.setValueAtTime(0.06, ctx.currentTime);
                  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
                  osc.connect(gain);
                  gain.connect(ctx.destination);
                  osc.start();
                  osc.stop(ctx.currentTime + 0.25);
                }
              } catch {
                // تجاهل في حال حظر المتصفح للصوت التلقائي
              }
            }
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Notification;
            setNotifications((prev) =>
              prev.map((n) => (n.id === updated.id ? updated : n))
            );
            loadNotifications();
          } else if (payload.eventType === 'DELETE') {
            const deletedId = payload.old?.id;
            if (deletedId) {
              setNotifications((prev) => prev.filter((n) => n.id !== deletedId));
            }
            loadNotifications();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profileId, loadNotifications]);

  const markAsRead = useCallback(async (id: string) => {
    if (!profileId) return;
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
  }, [profileId]);

  const markAllAsRead = useCallback(async () => {
    if (!profileId) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', profileId)
      .eq('is_read', false);
  }, [profileId]);

  const deleteNotification = useCallback(async (id: string) => {
    if (!profileId) return;
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.is_read) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((n) => n.id !== id);
    });
    await supabase.from('notifications').delete().eq('id', id);
  }, [profileId]);

  return {
    notifications,
    unreadCount,
    loading,
    latestNotification,
    clearLatestNotification,
    loadNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  };
}