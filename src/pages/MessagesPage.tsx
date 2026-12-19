import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Send,
  ArrowRight,
  MessageCircle,
  Loader2,
  Search,
  Check,
  CheckCheck,
  AlertCircle,
  Lock,
  Trash2,
  Pencil,
  Ban,
  X,
  ChevronDown,
  Copy,
  Briefcase,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { canPerformAction } from '@/lib/rateLimit';
import { useAuth } from '@/contexts/AuthContext';
import type { Conversation, Message, Profile } from '@/types';

type ExtendedProfile = Profile & {
  business_name?: string | null;
};

type ConversationWithMeta = Conversation & {
  unreadCount?: number;
};

type ThreadGroup = {
  otherUserId: string;
  otherUser?: ExtendedProfile;
  conversations: ConversationWithMeta[];
  conversationIds: string[];
  latestConv: ConversationWithMeta;
  lastMessage?: MessageWithSender;
  unreadCount: number;
};

type MessageWithSender = Message & {
  _optimistic?: boolean;
  edited_at?: string | null;
  is_deleted?: boolean;
  deleted_for?: string[] | null;
  sender?: {
    id: string;
    full_name?: string | null;
    business_name?: string | null;
    avatar_url?: string | null;
  };
};

const EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 دقيقة

const getCacheKey = (userId: string) => `mahra_convs_cache_${userId}`;

function stripHugeBase64(profile?: ExtendedProfile): ExtendedProfile | undefined {
  if (!profile) return profile;
  const av = profile.avatar_url;
  if (av && av.startsWith('data:') && av.length > 2000) {
    return { ...profile, avatar_url: null };
  }
  return profile;
}

function readConversationsCache(userId: string): ConversationWithMeta[] {
  try {
    const raw = localStorage.getItem(getCacheKey(userId));
    return raw ? (JSON.parse(raw) as ConversationWithMeta[]) : [];
  } catch {
    return [];
  }
}

function saveConversationsCache(userId: string, items: ConversationWithMeta[]) {
  try {
    // لا نخزّن نصوص Base64 الضخمة داخل localStorage حتى يبقى الفتح فورياً
    const light = items.map((item) => ({
      ...item,
      user1: stripHugeBase64(item.user1 as ExtendedProfile | undefined),
      user2: stripHugeBase64(item.user2 as ExtendedProfile | undefined),
    }));
    localStorage.setItem(getCacheKey(userId), JSON.stringify(light));
  } catch {
    // تجاهل إذا امتلأت مساحة localStorage
  }
}

// نقش خلفية المحادثة بهوية منصة مِهرة
const MIHRA_CHAT_PATTERN = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220' viewBox='0 0 220 220'>
    <g fill='none' stroke='#312E81' stroke-width='1.35' stroke-linecap='round' stroke-linejoin='round' opacity='0.075'>
      <path d='M26 36h22v13a9 9 0 0 1-9 9h-4a9 9 0 0 1-9-9V36z'/>
      <path d='M48 39h4a4 4 0 0 1 0 8h-4'/>
      <path d='M32 28c0-3 2-4 2-6M40 28c0-3 2-4 2-6'/>
      <rect x='132' y='28' width='28' height='20' rx='4'/>
      <path d='M141 28v-4a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v4'/>
      <path d='M132 37h28'/>
      <circle cx='186' cy='96' r='13'/>
      <path d='M186 89v7l5 3'/>
      <path d='M22 126h32'/>
      <path d='M25 126a13 13 0 0 1 26 0'/>
      <circle cx='38' cy='111' r='2'/>
      <path d='M102 92h22a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5h-13l-6 5v-5h-3a5 5 0 0 1-5-5V97a5 5 0 0 1 5-5z'/>
      <path d='M84 168l3.2 6.5 7.2 1-5.2 5.1 1.2 7.2-6.4-3.4-6.4 3.4 1.2-7.2-5.2-5.1 7.2-1z'/>
      <path d='M168 164l11 4v8c0 7-4.7 13-11 15-6.3-2-11-8-11-15v-8l11-4z'/>
      <path d='M164 176l3 3 5-6'/>
    </g>
    <g fill='none' stroke='#0D9488' stroke-width='1.35' stroke-linecap='round' stroke-linejoin='round' opacity='0.085'>
      <path d='M92 42l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'/>
      <path d='M34 182l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z'/>
      <path d='M146 132l1.5 4.2 4.2 1.5-4.2 1.5-1.5 4.2-1.5-4.2-4.2-1.5 4.2-1.5z'/>
      <circle cx='72' cy='74' r='2'/>
      <circle cx='154' cy='72' r='2'/>
      <circle cx='66' cy='144' r='2'/>
      <circle cx='124' cy='196' r='2'/>
      <circle cx='198' cy='146' r='2'/>
      <circle cx='18' cy='76' r='1.8'/>
    </g>
  </svg>`
)}")`;

function getDisplayName(user?: ExtendedProfile | null, fallback = 'مستخدم مِهرة'): string {
  if (!user) return fallback;
  return user.business_name?.trim() || user.full_name?.trim() || fallback;
}

function canEditMessage(msg: MessageWithSender, currentUserId: string): boolean {
  if (msg.sender_id !== currentUserId) return false;
  if (msg.is_deleted || msg._optimistic) return false;
  const elapsed = Date.now() - new Date(msg.created_at).getTime();
  return elapsed <= EDIT_WINDOW_MS;
}

function getRemainingEditMinutes(msg: MessageWithSender): number {
  const remainingMs = EDIT_WINDOW_MS - (Date.now() - new Date(msg.created_at).getTime());
  return Math.max(1, Math.ceil(remainingMs / 60000));
}

export default function MessagesPage() {
  const { profile, session, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<ConversationWithMeta[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageWithSender[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [initializingDirectChat, setInitializingDirectChat] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // حالات التعديل والحذف وموقع الفقاعة عند الضغط المطوّل
  const [activeMessage, setActiveMessage] = useState<MessageWithSender | null>(null);
  const [activeRect, setActiveRect] = useState<DOMRect | null>(null);
  const [editingMessage, setEditingMessage] = useState<MessageWithSender | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // حالات السحب المطاطي (مثل واتساب) وزر النزول لآخر رسالة
  const [pullOffset, setPullOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const touchStartYRef = useRef<number | null>(null);

  // مؤقتات الضغط المطوّل ومنع تكرار طلبات الشبكة
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMarkedReadRef = useRef<string>('');
  const conversationsRef = useRef<ConversationWithMeta[]>([]);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const handledToUserRef = useRef<string | null>(null);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const closeActionMenu = () => {
    setActiveMessage(null);
    setActiveRect(null);
  };

  const handleCloseChat = () => {
    setSelectedId(null);
    setSearchParams({}, { replace: true });
  };

  const startLongPress = (
    msg: MessageWithSender,
    x: number,
    y: number,
    targetEl: HTMLElement
  ) => {
    if (msg._optimistic) return;
    longPressStartRef.current = { x, y };
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);

    longPressTimerRef.current = setTimeout(() => {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(18);
      }
      setActiveRect(targetEl.getBoundingClientRect());
      setActiveMessage(msg);
      longPressTimerRef.current = null;
    }, 450);
  };

  const moveLongPress = (x: number, y: number) => {
    if (!longPressStartRef.current || !longPressTimerRef.current) return;
    const dx = Math.abs(x - longPressStartRef.current.x);
    const dy = Math.abs(y - longPressStartRef.current.y);
    if (dx > 10 || dy > 10) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!loading && !session) {
      navigate('/auth/signin', { state: { from: '/messages' } });
    }
  }, [session, loading, navigate]);

  // العرض الفوري من التخزين المؤقت (0ms مثل واتساب) قبل وصول رد الشبكة
  useEffect(() => {
    if (!profile?.id) return;
    const cached = readConversationsCache(profile.id);
    if (cached.length > 0) {
      setConversations(cached);
      setLoadingConversations(false);
    }
  }, [profile?.id]);

  const loadConversations = useCallback(async () => {
    if (!profile) return [] as ConversationWithMeta[];
    const { data } = await supabase
      .from('conversations')
      .select('*, listing:listings(*)')
      .or(`user1_id.eq.${profile.id},user2_id.eq.${profile.id}`)
      .order('updated_at', { ascending: false });

    const rawConvs = (data as Conversation[]) || [];

    const userIds = Array.from(
      new Set(
        rawConvs
          .flatMap((c) => [c.user1_id, c.user2_id])
          .filter((v): v is string => Boolean(v))
      )
    );

    const profilesMap = new Map<string, ExtendedProfile>();
    if (userIds.length > 0) {
      const { data: publicProfilesData } = await supabase
        .from('public_profiles')
        .select('id, full_name, business_name, avatar_url, account_type, is_verified, provider_verified')
        .in('id', userIds);

      (publicProfilesData || []).forEach((p: Record<string, unknown>) => {
        profilesMap.set(p.id as string, p as unknown as ExtendedProfile);
      });
    }

    const convIds = rawConvs.map((c) => c.id);
    const lastMsgMap = new Map<string, MessageWithSender>();
    const unreadCountMap = new Map<string, number>();

    // طلب واحد لجميع رسائل المحادثات بدلاً من طلبين لكل محادثة (يوقف مشكلة N+1)
    if (convIds.length > 0) {
      const { data: allMessages } = await supabase
        .from('messages')
        .select('id, conversation_id, sender_id, body, created_at, read_at, edited_at, is_deleted, deleted_for')
        .in('conversation_id', convIds)
        .order('created_at', { ascending: false });

      for (const msg of (allMessages as MessageWithSender[]) || []) {
        if (!lastMsgMap.has(msg.conversation_id)) {
          lastMsgMap.set(msg.conversation_id, msg);
        }
        if (!msg.read_at && msg.sender_id !== profile.id) {
          unreadCountMap.set(
            msg.conversation_id,
            (unreadCountMap.get(msg.conversation_id) || 0) + 1
          );
        }
      }
    }

    const withLast: ConversationWithMeta[] = rawConvs.map((conv) => ({
      ...conv,
      user1: profilesMap.get(conv.user1_id),
      user2: profilesMap.get(conv.user2_id),
      lastMessage: lastMsgMap.get(conv.id),
      unreadCount: unreadCountMap.get(conv.id) || 0,
    }));

    setConversations(withLast);
    saveConversationsCache(profile.id, withLast);
    setLoadingConversations(false);
    return withLast;
  }, [profile]);

  const scheduleConversationsRefresh = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      loadConversations();
    }, 400);
  }, [loadConversations]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // تجميع المحادثات حسب الشخص حتى لا يتكرر نفس الاسم لكل خدمة
  const threadGroups = useMemo<ThreadGroup[]>(() => {
    if (!profile) return [];
    const map = new Map<string, ThreadGroup>();

    for (const conv of conversations) {
      const otherUserId = conv.user1_id === profile.id ? conv.user2_id : conv.user1_id;
      const otherUser = (
        conv.user1_id === profile.id ? conv.user2 : conv.user1
      ) as ExtendedProfile | undefined;

      const existing = map.get(otherUserId);
      const convLastMsg = conv.lastMessage as MessageWithSender | undefined;

      if (!existing) {
        map.set(otherUserId, {
          otherUserId,
          otherUser,
          conversations: [conv],
          conversationIds: [conv.id],
          latestConv: conv,
          lastMessage: convLastMsg,
          unreadCount: conv.unreadCount || 0,
        });
      } else {
        existing.conversations.push(conv);
        existing.conversationIds.push(conv.id);
        existing.unreadCount += conv.unreadCount || 0;

        if (
          new Date(conv.updated_at).getTime() >
          new Date(existing.latestConv.updated_at).getTime()
        ) {
          existing.latestConv = conv;
        }

        if (convLastMsg) {
          if (
            !existing.lastMessage ||
            new Date(convLastMsg.created_at).getTime() >
              new Date(existing.lastMessage.created_at).getTime()
          ) {
            existing.lastMessage = convLastMsg;
          }
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const timeA = a.lastMessage?.created_at || a.latestConv.updated_at;
      const timeB = b.lastMessage?.created_at || b.latestConv.updated_at;
      return new Date(timeB).getTime() - new Date(timeA).getTime();
    });
  }, [conversations, profile]);

  // المحادثة المجمّعة المفتوحة حالياً
  const activeThread = useMemo(
    () => threadGroups.find((t) => t.conversationIds.includes(selectedId || '')),
    [threadGroups, selectedId]
  );

  // خريطة للوصول السريع لتفاصيل كل خدمة من معرف المحادثة
  const convMap = useMemo(() => {
    const m = new Map<string, ConversationWithMeta>();
    conversations.forEach((c) => m.set(c.id, c));
    return m;
  }, [conversations]);

  const activeConvIdsKey = activeThread ? activeThread.conversationIds.slice().sort().join(',') : '';

  const markThreadAsRead = useCallback(
    async (convIds: string[]) => {
      if (!profile || convIds.length === 0) return;
      const key = convIds.slice().sort().join(',');
      const hasUnread = conversationsRef.current.some(
        (c) => convIds.includes(c.id) && (c.unreadCount || 0) > 0
      );
      if (!hasUnread || lastMarkedReadRef.current === key) return;

      lastMarkedReadRef.current = key;
      const nowIso = new Date().toISOString();

      // تصفير عداد غير المقروء محلياً فوراً بدون إعادة تحميل القائمة
      setConversations((prev) => {
        const updated = prev.map((c) =>
          convIds.includes(c.id) ? { ...c, unreadCount: 0 } : c
        );
        saveConversationsCache(profile.id, updated);
        return updated;
      });

      await supabase
        .from('messages')
        .update({ read_at: nowIso })
        .in('conversation_id', convIds)
        .neq('sender_id', profile.id)
        .is('read_at', null);
    },
    [profile]
  );

  useEffect(() => {
    if (!profile || loadingConversations) return;

    const convId = searchParams.get('conv');
    if (convId && conversations.some((c) => c.id === convId)) {
      setSelectedId(convId);
      return;
    }

    const toUserId = searchParams.get('to');
    if (!toUserId || toUserId === profile.id || handledToUserRef.current === toUserId) {
      return;
    }

    handledToUserRef.current = toUserId;
    setInitializingDirectChat(true);

    (async () => {
      try {
        const existingLocal = conversations.find(
          (c) =>
            (c.user1_id === profile.id && c.user2_id === toUserId) ||
            (c.user1_id === toUserId && c.user2_id === profile.id)
        );

        if (existingLocal) {
          setSelectedId(existingLocal.id);
          setSearchParams({ conv: existingLocal.id }, { replace: true });
          return;
        }

        const { data: existingDb } = await supabase
          .from('conversations')
          .select('id')
          .or(
            `and(user1_id.eq.${profile.id},user2_id.eq.${toUserId}),and(user1_id.eq.${toUserId},user2_id.eq.${profile.id})`
          )
          .limit(1)
          .maybeSingle();

        if (existingDb?.id) {
          await loadConversations();
          setSelectedId(existingDb.id);
          setSearchParams({ conv: existingDb.id }, { replace: true });
          return;
        }

        const { data: createdConv, error: createError } = await supabase
          .from('conversations')
          .insert({
            user1_id: profile.id,
            user2_id: toUserId,
          })
          .select('id')
          .single();

        if (!createError && createdConv?.id) {
          await loadConversations();
          setSelectedId(createdConv.id);
          setSearchParams({ conv: createdConv.id }, { replace: true });
        }
      } finally {
        setInitializingDirectChat(false);
      }
    })();
  }, [profile, loadingConversations, conversations, searchParams, setSearchParams, loadConversations]);

  // الاستماع اللحظي الفوري (إرسال / استلام / قراءة / تعديل / حذف) للمحادثة والقائمة الجانبية
  useEffect(() => {
    if (!profile) return;
    const activeIds = activeConvIdsKey ? activeConvIdsKey.split(',') : [];

    const channel = supabase
      .channel(`messages:${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new as MessageWithSender;
          const isActiveChat = activeIds.includes(newMsg.conversation_id);
          const isFromOther = newMsg.sender_id !== profile.id;

          // 1) تحديث فوري داخل شاشة المحادثة المفتوحة
          if (isActiveChat) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });

            if (isFromOther && document.visibilityState === 'visible') {
              supabase
                .from('messages')
                .update({ read_at: new Date().toISOString() })
                .eq('id', newMsg.id)
                .then();
            }
          }

          // 2) تحديث فوري للقائمة الجانبية (آخر رسالة + عداد غير المقروء)
          let foundConv = false;
          setConversations((prev) => {
            const updated = prev.map((c) => {
              if (c.id !== newMsg.conversation_id) return c;
              foundConv = true;
              const shouldIncrement =
                isFromOther && !(isActiveChat && document.visibilityState === 'visible');
              return {
                ...c,
                updated_at: newMsg.created_at,
                lastMessage: newMsg,
                unreadCount: shouldIncrement ? (c.unreadCount || 0) + 1 : c.unreadCount || 0,
              };
            });
            saveConversationsCache(profile.id, updated);
            return updated;
          });

          // لا نجلب القائمة من الشبكة إلا إذا كانت المحادثة جديدة كلياً غير موجودة عندنا
          if (!foundConv) {
            scheduleConversationsRefresh();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        (payload) => {
          const updatedMsg = payload.new as MessageWithSender;

          // 1) تحديث فوري لحالة القراءة أو التعديل أو الحذف داخل المحادثة
          if (activeIds.includes(updatedMsg.conversation_id)) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === updatedMsg.id
                  ? {
                      ...m,
                      body: updatedMsg.body,
                      read_at: updatedMsg.read_at,
                      edited_at: updatedMsg.edited_at,
                      is_deleted: updatedMsg.is_deleted,
                      deleted_for: updatedMsg.deleted_for,
                    }
                  : m
              )
            );
          }

          // 2) تحديث فوري للصحّين الزرقاء وآخر رسالة في القائمة الجانبية
          if (
            updatedMsg.read_at !== undefined ||
            updatedMsg.body !== undefined ||
            updatedMsg.is_deleted ||
            updatedMsg.deleted_for
          ) {
            setConversations((prev) => {
              const updated = prev.map((c) =>
                c.id === updatedMsg.conversation_id && c.lastMessage?.id === updatedMsg.id
                  ? { ...c, lastMessage: { ...c.lastMessage, ...updatedMsg } }
                  : c
              );
              saveConversationsCache(profile.id, updated);
              return updated;
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile, activeConvIdsKey, scheduleConversationsRefresh]);

  const loadThreadMessages = useCallback(async (convIds: string[]) => {
    if (convIds.length === 0) return;
    setLoadingMessages(true);
    const { data } = await supabase
      .from('messages')
      .select('id, conversation_id, sender_id, body, read_at, created_at, edited_at, is_deleted, deleted_for')
      .in('conversation_id', convIds)
      .order('created_at', { ascending: true });

    const rawMessages = (data as MessageWithSender[]) || [];

    const senderIds = Array.from(
      new Set(rawMessages.map((m) => m.sender_id).filter((v): v is string => Boolean(v)))
    );

    if (senderIds.length > 0) {
      const { data: sendersData } = await supabase
        .from('public_profiles')
        .select('id, full_name, business_name, avatar_url')
        .in('id', senderIds);

      const sendersMap = new Map(
        (sendersData || []).map((s: Record<string, unknown>) => [s.id as string, s])
      );

      const enrichedMessages: MessageWithSender[] = rawMessages.map((msg) => ({
        ...msg,
        sender: sendersMap.get(msg.sender_id) as MessageWithSender['sender'],
      }));

      setMessages(enrichedMessages);
    } else {
      setMessages(rawMessages);
    }

    setLoadingMessages(false);
  }, []);

  useEffect(() => {
    if (!activeConvIdsKey || !profile) return;
    const convIds = activeConvIdsKey.split(',');
    lastMarkedReadRef.current = '';
    setSendError(null);
    setEditingMessage(null);
    closeActionMenu();
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    loadThreadMessages(convIds);
    markThreadAsRead(convIds);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        markThreadAsRead(convIds);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [activeConvIdsKey, profile, loadThreadMessages, markThreadAsRead]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  }, []);

  useEffect(() => {
    if (!showScrollBottom) {
      scrollToBottom('auto');
    }
  }, [messages.length, showScrollBottom, scrollToBottom]);

  const handleScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 120);
  };

  // تأثير السحب المطاطي (Bounce) عند حافة الأعلى والأسفل مثل واتساب
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0].clientY;
    setIsDragging(false);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = messagesContainerRef.current;
    if (!el || touchStartYRef.current === null) return;
    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    const atTop = el.scrollTop <= 0;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;

    if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
      const damped = Math.sign(deltaY) * Math.min(Math.pow(Math.abs(deltaY), 0.78) * 1.4, 72);
      setIsDragging(true);
      setPullOffset(damped);
    } else if (pullOffset !== 0) {
      setPullOffset(0);
    }
  };

  const handleTouchEnd = () => {
    touchStartYRef.current = null;
    setIsDragging(false);
    setPullOffset(0);
  };

  const handleInputChange = (value: string) => {
    setNewMessage(value);
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  };

  const startEditingMessage = (msg: MessageWithSender) => {
    if (!profile || !canEditMessage(msg, profile.id)) {
      setSendError('انتهت مهلة التعديل (15 دقيقة من وقت الإرسال).');
      closeActionMenu();
      return;
    }
    setEditingMessage(msg);
    setNewMessage(msg.body);
    closeActionMenu();
    setSendError(null);
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.style.height = 'auto';
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 112)}px`;
      }
    }, 50);
  };

  const cancelEditing = () => {
    setEditingMessage(null);
    setNewMessage('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
  };

  const handleDeleteForMe = async (msg: MessageWithSender) => {
    if (!profile) return;
    setActionLoading(true);
    const currentList = Array.isArray(msg.deleted_for) ? msg.deleted_for : [];
    const updatedList = Array.from(new Set([...currentList, profile.id]));

    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, deleted_for: updatedList } : m))
    );
    setConversations((prev) => {
      const updated = prev.map((c) =>
        c.id === msg.conversation_id && c.lastMessage?.id === msg.id
          ? { ...c, lastMessage: { ...c.lastMessage, deleted_for: updatedList } }
          : c
      );
      saveConversationsCache(profile.id, updated);
      return updated;
    });
    closeActionMenu();

    const { error } = await supabase
      .from('messages')
      .update({ deleted_for: updatedList })
      .eq('id', msg.id);

    if (error) {
      setSendError('تعذر حذف الرسالة، تأكد من تحديث إعدادات قاعدة البيانات.');
      if (activeThread) loadThreadMessages(activeThread.conversationIds);
    }
    setActionLoading(false);
  };

  const handleDeleteForEveryone = async (msg: MessageWithSender) => {
    if (!profile || msg.sender_id !== profile.id) return;
    setActionLoading(true);

    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, is_deleted: true, body: '' } : m))
    );
    setConversations((prev) => {
      const updated = prev.map((c) =>
        c.id === msg.conversation_id && c.lastMessage?.id === msg.id
          ? { ...c, lastMessage: { ...c.lastMessage, is_deleted: true, body: '' } }
          : c
      );
      saveConversationsCache(profile.id, updated);
      return updated;
    });
    closeActionMenu();

    const { error } = await supabase
      .from('messages')
      .update({ is_deleted: true, body: '' })
      .eq('id', msg.id)
      .eq('sender_id', profile.id);

    if (error) {
      setSendError('تعذر حذف الرسالة لدى الجميع، حاول مجدداً.');
      if (activeThread) loadThreadMessages(activeThread.conversationIds);
    }
    setActionLoading(false);
  };

  const handleSend = async () => {
    const body = newMessage.trim();
    const targetConvId = activeThread?.latestConv.id || selectedId;
    if (!body || !targetConvId || !profile) return;

    // وضع تعديل رسالة
    if (editingMessage) {
      if (!canEditMessage(editingMessage, profile.id)) {
        setSendError('انتهت مهلة التعديل (15 دقيقة من وقت الإرسال).');
        cancelEditing();
        return;
      }

      if (body === editingMessage.body.trim()) {
        cancelEditing();
        return;
      }

      const targetId = editingMessage.id;
      const nowIso = new Date().toISOString();
      const previousBody = editingMessage.body;

      setSendError(null);
      setEditingMessage(null);
      setNewMessage('');
      if (inputRef.current) inputRef.current.style.height = 'auto';

      setMessages((prev) =>
        prev.map((m) => (m.id === targetId ? { ...m, body, edited_at: nowIso } : m))
      );
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === editingMessage.conversation_id && c.lastMessage?.id === targetId
            ? { ...c, lastMessage: { ...c.lastMessage, body, edited_at: nowIso } }
            : c
        );
        saveConversationsCache(profile.id, updated);
        return updated;
      });

      const { error } = await supabase
        .from('messages')
        .update({ body, edited_at: nowIso })
        .eq('id', targetId)
        .eq('sender_id', profile.id);

      if (error) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === targetId
              ? { ...m, body: previousBody, edited_at: editingMessage.edited_at }
              : m
          )
        );
        setSendError('تعذر تعديل الرسالة، حاول مجدداً.');
      }
      return;
    }

    // وضع إرسال رسالة جديدة ضمن أحدث خدمة مع هذا الشخص
    if (!canPerformAction('send_message', 5, 5000)) {
      setSendError('أرسلت عدة رسائل بسرعة، انتظر لحظة وحاول مجدداً.');
      return;
    }

    setSendError(null);
    setNewMessage('');
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const currentProfile = profile as ExtendedProfile;

    const optimisticMsg: MessageWithSender = {
      id: tempId,
      conversation_id: targetConvId,
      sender_id: profile.id,
      body,
      read_at: null,
      created_at: nowIso,
      edited_at: null,
      is_deleted: false,
      deleted_for: [],
      _optimistic: true,
      sender: {
        id: profile.id,
        full_name: currentProfile.full_name,
        business_name: currentProfile.business_name,
        avatar_url: currentProfile.avatar_url,
      },
    };

    // تحديث فوري لشاشة المحادثة والقائمة الجانبية عند الإرسال
    setMessages((prev) => [...prev, optimisticMsg]);
    setConversations((prev) => {
      const updated = prev.map((c) =>
        c.id === targetConvId
          ? { ...c, updated_at: nowIso, lastMessage: optimisticMsg }
          : c
      );
      return updated;
    });
    setShowScrollBottom(false);

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: targetConvId,
        sender_id: profile.id,
        body,
      })
      .select('id, conversation_id, sender_id, body, read_at, created_at, edited_at, is_deleted, deleted_for')
      .single();

    if (error || !data) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setNewMessage(body);
      setSendError('تعذر إرسال الرسالة، يرجى المحاولة مرة أخرى.');
      return;
    }

    const confirmedMsg: MessageWithSender = {
      ...(data as MessageWithSender),
      _optimistic: false,
      sender: optimisticMsg.sender,
    };

    setMessages((prev) => {
      const withoutDupes = prev.filter((m) => m.id !== confirmedMsg.id);
      return withoutDupes.map((m) => (m.id === tempId ? confirmedMsg : m));
    });
    setConversations((prev) => {
      const updated = prev.map((c) =>
        c.id === targetConvId
          ? { ...c, updated_at: confirmedMsg.created_at, lastMessage: confirmedMsg }
          : c
      );
      saveConversationsCache(profile.id, updated);
      return updated;
    });

    await supabase
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', targetConvId);
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-[#312E81]" />
      </div>
    );
  }

  if (!session || !profile) return null;

  const otherUser = activeThread?.otherUser;
  const otherDisplayName = getDisplayName(otherUser);

  const visibleMessages = messages.filter(
    (msg) => !(Array.isArray(msg.deleted_for) && msg.deleted_for.includes(profile.id))
  );

  // أي خدمة جديدة مع نفس الشخص لم يُرسل فيها أي رسالة بعد (تظهر كبطاقة فاصل بأسفل المحادثة)
  const pendingServiceConvs = useMemo(() => {
    if (!activeThread) return [];
    const convIdsWithMessages = new Set(visibleMessages.map((m) => m.conversation_id));
    return activeThread.conversations
      .filter((c) => !convIdsWithMessages.has(c.id))
      .sort(
        (a, b) =>
          new Date(a.created_at || a.updated_at).getTime() -
          new Date(b.created_at || b.updated_at).getTime()
      );
  }, [activeThread, visibleMessages]);

  const filteredThreads = threadGroups.filter((thread) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const matchName =
      thread.otherUser?.full_name?.toLowerCase().includes(q) ||
      thread.otherUser?.business_name?.toLowerCase().includes(q);
    const matchService = thread.conversations.some((c) =>
      c.listing?.service_name?.toLowerCase().includes(q)
    );
    return matchName || matchService;
  });

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    if (diffHours < 24) {
      return date.toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('ar-YE', { day: 'numeric', month: 'short' });
  };

  const formatDividerDate = (dateStr?: string) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('ar-YE', {
      day: 'numeric',
      month: 'short',
    });
  };

  return (
    <div
      className={
        selectedId
          ? 'fixed inset-0 h-[100dvh] z-40 flex flex-col bg-[#F5F4FA] overflow-hidden md:static md:inset-auto md:h-auto md:z-auto md:block md:bg-transparent md:pb-8'
          : 'pb-20 md:pb-8'
      }
    >
      <div
        className={
          selectedId
            ? 'flex-1 flex flex-col min-h-0 w-full md:mx-auto md:max-w-5xl md:px-4 md:py-6'
            : 'mx-auto max-w-5xl px-4 py-6'
        }
      >
        <h1
          className={`text-xl font-black text-slate-800 mb-4 ${
            selectedId ? 'hidden md:block' : 'block'
          }`}
        >
          المحادثات
        </h1>

        {initializingDirectChat ? (
          <div className="card p-12 text-center m-4 md:m-0">
            <Loader2 size={36} className="mx-auto animate-spin text-[#312E81] mb-3" />
            <p className="text-slate-600 font-bold">جاري فتح المحادثة...</p>
          </div>
        ) : threadGroups.length === 0 && !loadingConversations ? (
          <div className="card p-12 text-center">
            <MessageCircle size={48} className="mx-auto text-slate-300 mb-4" />
            <p className="text-slate-400 text-lg font-bold mb-1">لا توجد محادثات بعد</p>
            <p className="text-sm text-slate-400">
              ابدأ بالتواصل مع المطاعم والكافيهات أو كوادر الضيافة في صنعاء من صفحة الشفتات أو الخبرات
            </p>
          </div>
        ) : (
          <div
            className={`flex overflow-hidden bg-white ${
              selectedId
                ? 'flex-1 min-h-0 md:flex-none md:h-[calc(100vh-195px)] md:min-h-[520px] md:rounded-2xl md:border md:border-slate-200 md:shadow-sm'
                : 'rounded-2xl border border-slate-200 shadow-sm min-h-[480px] md:h-[calc(100vh-195px)] md:min-h-[520px]'
            }`}
          >
            {/* القائمة الجانبية للمحادثات (شخص واحد بدون تكرار) */}
            <div
              className={`${
                selectedId ? 'hidden md:flex' : 'flex'
              } flex-col w-full md:w-80 border-l border-slate-200 bg-white shrink-0`}
            >
              <div className="p-3 border-b border-slate-200/80 bg-[#EEF2FF]/60">
                <div className="relative">
                  <Search
                    size={16}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="بحث بالاسم أو المنشأة أو الخدمة..."
                    className="w-full bg-white rounded-lg pl-3 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#312E81]/20 border border-slate-200/80 shadow-2xs"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto">
                {loadingConversations ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 size={24} className="animate-spin text-[#312E81]" />
                  </div>
                ) : (
                  filteredThreads.map((thread) => {
                    const other = thread.otherUser;
                    const displayName = getDisplayName(other);
                    const isActive = Boolean(activeThread?.otherUserId === thread.otherUserId);
                    const unreadCount = thread.unreadCount;
                    const lastMsg = thread.lastMessage;
                    const isLastFromMe = lastMsg?.sender_id === profile.id;
                    const isLastHiddenForMe =
                      Array.isArray(lastMsg?.deleted_for) &&
                      lastMsg.deleted_for.includes(profile.id);

                    const servicesCount = thread.conversations.length;
                    const lastPreview = isLastHiddenForMe
                      ? thread.latestConv.listing?.service_name || 'تنسيق شفت / خدمة'
                      : lastMsg?.is_deleted
                        ? 'تم حذف هذه الرسالة'
                        : lastMsg?.body ||
                          thread.latestConv.listing?.service_name ||
                          'تنسيق شفت / خدمة';

                    return (
                      <button
                        key={thread.otherUserId}
                        type="button"
                        onClick={() => {
                          setSelectedId(thread.latestConv.id);
                          setSearchParams({ conv: thread.latestConv.id }, { replace: true });
                        }}
                        className={`flex w-full items-center gap-3 px-4 py-3 text-right transition-colors border-b border-slate-50 ${
                          isActive ? 'bg-[#EEF2FF]' : 'hover:bg-slate-50'
                        }`}
                      >
                        {other?.avatar_url ? (
                          <img
                            src={other.avatar_url}
                            alt={displayName}
                            loading="lazy"
                            decoding="async"
                            className="h-12 w-12 rounded-full object-cover shrink-0"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                              e.currentTarget.nextElementSibling?.classList.remove('hidden');
                            }}
                          />
                        ) : null}
                        <div
                          className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white font-bold shrink-0 ${
                            other?.avatar_url ? 'hidden' : ''
                          }`}
                        >
                          {displayName.charAt(0) || '?'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-bold text-[15px] text-slate-800 truncate">
                                {displayName}
                              </span>
                              {servicesCount > 1 && (
                                <span className="shrink-0 rounded-full bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-bold text-[#312E81]">
                                  {servicesCount} خدمات
                                </span>
                              )}
                            </div>
                            {lastMsg && (
                              <span
                                className={`text-[11px] shrink-0 ${
                                  unreadCount > 0
                                    ? 'text-[#0D9488] font-bold'
                                    : 'text-slate-400'
                                }`}
                              >
                                {formatTime(lastMsg.created_at)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <div className="flex items-center gap-1 min-w-0 text-[13px] text-slate-500">
                              {isLastFromMe && lastMsg && !lastMsg.is_deleted && !isLastHiddenForMe && (
                                lastMsg._optimistic ? (
                                  <Check size={14} className="shrink-0 text-slate-400" />
                                ) : (
                                  <CheckCheck
                                    size={14}
                                    className={`shrink-0 ${
                                      lastMsg.read_at ? 'text-sky-500' : 'text-slate-400'
                                    }`}
                                  />
                                )
                              )}
                              <span
                                className={`truncate ${
                                  lastMsg?.is_deleted && !isLastHiddenForMe
                                    ? 'italic text-slate-400'
                                    : ''
                                }`}
                              >
                                {lastPreview}
                              </span>
                            </div>
                            {unreadCount > 0 && (
                              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0D9488] px-1.5 text-[11px] font-bold text-white shrink-0">
                                {unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* شاشة المحادثة */}
            {selectedId ? (
              <div className="relative flex flex-1 flex-col min-h-0 bg-[#F5F4FA]">
                {/* رأس المحادثة */}
                <div className="flex items-center gap-3 border-b border-slate-200/90 px-4 py-2.5 bg-white/95 backdrop-blur-xs shadow-2xs z-10 shrink-0">
                  <button
                    type="button"
                    onClick={handleCloseChat}
                    className="md:hidden text-slate-500 hover:text-slate-700 p-1"
                  >
                    <ArrowRight size={22} />
                  </button>
                  {otherUser?.avatar_url ? (
                    <img
                      src={otherUser.avatar_url}
                      alt={otherDisplayName}
                      loading="lazy"
                      decoding="async"
                      className="h-10 w-10 rounded-full object-cover ring-2 ring-[#EEF2FF]"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        e.currentTarget.nextElementSibling?.classList.remove('hidden');
                      }}
                    />
                  ) : null}
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white font-bold ${
                      otherUser?.avatar_url ? 'hidden' : ''
                    }`}
                  >
                    {otherDisplayName.charAt(0) || '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[15px] text-slate-800 truncate">
                      {otherDisplayName}
                    </p>
                    {activeThread?.latestConv.listing ? (
                      <p className="text-[12px] text-[#0D9488] font-medium truncate">
                        آخر طلب: {activeThread.latestConv.listing.service_name}
                        {activeThread.conversations.length > 1
                          ? ` • (${activeThread.conversations.length} خدمات)`
                          : ''}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Lock size={10} className="text-[#0D9488]" />
                        <span>تواصل مباشر وآمن</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* منطقة الرسائل مع فواصل الخدمات وحركة مطاطية مثل واتساب */}
                <div
                  ref={messagesContainerRef}
                  onScroll={handleScroll}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onTouchCancel={handleTouchEnd}
                  className="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 relative"
                  style={{
                    backgroundColor: '#F5F4FA',
                    backgroundImage: MIHRA_CHAT_PATTERN,
                    backgroundRepeat: 'repeat',
                    backgroundSize: '220px 220px',
                    WebkitOverflowScrolling: 'touch',
                  }}
                >
                  <div
                    className="space-y-2 will-change-transform"
                    style={{
                      transform: `translateY(${pullOffset}px)`,
                      transition: isDragging
                        ? 'none'
                        : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    {/* شريط تنبيه التشفير بين الطرفين */}
                    <div className="flex justify-center mb-3">
                      <div className="inline-flex items-center gap-2 rounded-xl bg-white/90 backdrop-blur-xs border border-[#312E81]/15 px-3.5 py-2 text-center shadow-2xs max-w-md">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EEF2FF] text-[#312E81]">
                          <Lock size={12} />
                        </span>
                        <p className="text-[11px] leading-relaxed text-slate-600 font-medium">
                          <span className="font-extrabold text-[#312E81]">
                            المحادثة مشفرة بين الطرفين
                          </span>{' '}
                          — لا يمكن لأي طرف خارج هذه المحادثة قراءة الرسائل.
                        </p>
                      </div>
                    </div>

                    {loadingMessages ? (
                      <div className="flex items-center justify-center py-12">
                        <Loader2 size={24} className="animate-spin text-[#312E81]" />
                      </div>
                    ) : (
                      <>
                        {visibleMessages.map((msg, idx) => {
                          const isMine = msg.sender_id === profile.id;
                          const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                          const isNewServiceSection =
                            !prevMsg || prevMsg.conversation_id !== msg.conversation_id;
                          const sectionConv = convMap.get(msg.conversation_id);
                          const sectionTitle =
                            sectionConv?.listing?.service_name || 'تنسيق شفت / خدمة';

                          const senderName =
                            msg.sender?.business_name ||
                            msg.sender?.full_name ||
                            (isMine
                              ? getDisplayName(profile as ExtendedProfile)
                              : otherDisplayName);

                          return (
                            <div key={msg.id} className="space-y-2">
                              {/* فاصل تفاصيل الخدمة داخل المحادثة */}
                              {isNewServiceSection && sectionConv && (
                                <div className="flex items-center gap-2 my-3 select-none">
                                  <div className="h-px flex-1 bg-slate-300/60" />
                                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/95 border border-[#0D9488]/25 px-3 py-1 shadow-2xs">
                                    <Briefcase size={12} className="text-[#0D9488] shrink-0" />
                                    <span className="text-[11px] font-bold text-slate-700">
                                      {sectionTitle}
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      - {formatDividerDate(sectionConv.created_at || msg.created_at)}
                                    </span>
                                  </div>
                                  <div className="h-px flex-1 bg-slate-300/60" />
                                </div>
                              )}

                              {/* في وضع RTL: justify-start = يمين (رسائلي) | justify-end = يسار (المستلم) */}
                              <div
                                className={`flex ${
                                  isMine ? 'justify-start' : 'justify-end'
                                }`}
                              >
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    if (!msg._optimistic) {
                                      setActiveRect(e.currentTarget.getBoundingClientRect());
                                      setActiveMessage(msg);
                                    }
                                  }}
                                  onTouchStart={(e) => {
                                    const t = e.touches[0];
                                    startLongPress(msg, t.clientX, t.clientY, e.currentTarget);
                                  }}
                                  onTouchMove={(e) => {
                                    const t = e.touches[0];
                                    moveLongPress(t.clientX, t.clientY);
                                  }}
                                  onTouchEnd={cancelLongPress}
                                  onTouchCancel={cancelLongPress}
                                  onMouseDown={(e) => {
                                    if (e.button !== 0) return;
                                    startLongPress(msg, e.clientX, e.clientY, e.currentTarget);
                                  }}
                                  onMouseMove={(e) => moveLongPress(e.clientX, e.clientY)}
                                  onMouseUp={cancelLongPress}
                                  onMouseLeave={cancelLongPress}
                                  onKeyDown={(e) => {
                                    if ((e.key === 'Enter' || e.key === ' ') && !msg._optimistic) {
                                      setActiveRect(e.currentTarget.getBoundingClientRect());
                                      setActiveMessage(msg);
                                    }
                                  }}
                                  className={`cursor-pointer select-none [-webkit-touch-callout:none] max-w-[82%] md:max-w-[66%] px-3.5 py-2 text-[14px] shadow-xs relative ${
                                    msg.is_deleted
                                      ? 'bg-white/80 text-slate-400 border border-dashed border-slate-300 rounded-2xl'
                                      : isMine
                                        ? 'bg-[#312E81] text-white rounded-2xl rounded-tr-sm'
                                        : 'bg-white/95 backdrop-blur-xs text-slate-900 border border-slate-200/80 rounded-2xl rounded-tl-sm'
                                  }`}
                                >
                                  {!isMine && !msg.is_deleted && (
                                    <span className="text-[11px] font-bold text-[#0D9488] mb-0.5 block select-none">
                                      {senderName}
                                    </span>
                                  )}

                                  {msg.is_deleted ? (
                                    <p className="flex items-center gap-1.5 text-[13px] italic select-none">
                                      <Ban size={14} className="shrink-0" />
                                      <span>تم حذف هذه الرسالة</span>
                                    </p>
                                  ) : (
                                    <p className="leading-relaxed whitespace-pre-wrap break-words">
                                      {msg.body}
                                    </p>
                                  )}

                                  <div className="flex items-center justify-end gap-1 mt-1 float-left mr-3 select-none">
                                    {msg.edited_at && !msg.is_deleted && (
                                      <span
                                        className={`text-[10px] italic ${
                                          isMine ? 'text-indigo-200/85' : 'text-slate-400'
                                        }`}
                                      >
                                        تم التعديل
                                      </span>
                                    )}
                                    <span
                                      className={`text-[10px] ${
                                        msg.is_deleted
                                          ? 'text-slate-400'
                                          : isMine
                                            ? 'text-indigo-200/90'
                                            : 'text-slate-400'
                                      }`}
                                    >
                                      {formatTime(msg.created_at)}
                                    </span>
                                    {isMine && !msg.is_deleted && (
                                      <span
                                        title={
                                          msg._optimistic
                                            ? 'جاري الإرسال'
                                            : msg.read_at
                                              ? 'تمت القراءة'
                                              : 'تم الاستلام'
                                        }
                                        className="inline-flex items-center"
                                      >
                                        {msg._optimistic ? (
                                          <Check size={14} className="text-indigo-300/75" />
                                        ) : (
                                          <CheckCheck
                                            size={15}
                                            strokeWidth={2.4}
                                            className={`transition-colors duration-300 ${
                                              msg.read_at
                                                ? 'text-sky-400 drop-shadow-[0_0_4px_rgba(56,189,248,0.45)]'
                                                : 'text-slate-300/85'
                                            }`}
                                          />
                                        )}
                                      </span>
                                    )}
                                  </div>
                                  <div className="clear-both"></div>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {/* فواصل الخدمات الجديدة التي لم تبدأ فيها رسائل بعد */}
                        {pendingServiceConvs.map((conv) => (
                          <div key={conv.id} className="my-3 flex flex-col items-center gap-1 select-none">
                            <div className="w-full flex items-center gap-2">
                              <div className="h-px flex-1 bg-slate-300/60" />
                              <div className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#312E81]/25 px-3.5 py-1.5 shadow-xs">
                                <Briefcase size={13} className="text-[#312E81] shrink-0" />
                                <span className="text-[11px] font-extrabold text-[#312E81]">
                                  طلب خدمة جديد: {conv.listing?.service_name || 'تنسيق شفت / خدمة'}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  - {formatDividerDate(conv.created_at || conv.updated_at)}
                                </span>
                              </div>
                              <div className="h-px flex-1 bg-slate-300/60" />
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>

                {/* زر عائم للنزول لآخر رسالة */}
                {showScrollBottom && (
                  <button
                    type="button"
                    onClick={() => scrollToBottom('smooth')}
                    aria-label="الانتقال إلى آخر رسالة"
                    className="absolute left-4 bottom-20 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#312E81] border border-slate-200 shadow-md hover:bg-[#EEF2FF] active:scale-95 transition-all"
                  >
                    <ChevronDown size={20} />
                  </button>
                )}

                {sendError && (
                  <div className="bg-rose-50 border-t border-rose-200 px-4 py-2 flex items-center justify-between text-xs font-bold text-rose-700 shrink-0">
                    <span className="flex items-center gap-1.5">
                      <AlertCircle size={14} />
                      {sendError}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSendError(null)}
                      className="underline"
                    >
                      إغلاق
                    </button>
                  </div>
                )}

                {/* صندوق الإدخال والإرسال */}
                <div className="bg-white/95 backdrop-blur-xs border-t border-slate-200/90 px-3.5 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] md:pb-2.5 flex items-end gap-2 shrink-0">
                  <div className="flex-1 flex items-center rounded-3xl bg-slate-100/90 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#312E81]/20 border border-slate-200/70 focus-within:border-[#312E81]/40 transition-all px-4 py-2">
                    <textarea
                      ref={editingMessage ? undefined : inputRef}
                      rows={1}
                      value={editingMessage ? '' : newMessage}
                      onChange={(e) => {
                        if (!editingMessage) handleInputChange(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder="اكتب رسالتك لتنسيق الشفت أو العمل..."
                      className="w-full resize-none bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none max-h-28 leading-relaxed"
                      dir="rtl"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={Boolean(editingMessage) || !newMessage.trim()}
                    aria-label="إرسال الرسالة"
                    style={{
                      background:
                        !editingMessage && newMessage.trim()
                          ? 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)'
                          : undefined,
                    }}
                    className={`flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200 shrink-0 ${
                      !editingMessage && newMessage.trim()
                        ? 'text-white shadow-md shadow-indigo-950/20 hover:opacity-95 active:scale-90'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Send
                      size={18}
                      className={`rotate-180 -ml-0.5 transition-transform duration-200 ${
                        !editingMessage && newMessage.trim() ? 'scale-105' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="hidden md:flex flex-1 flex-col items-center justify-center text-center"
                style={{
                  backgroundColor: '#F5F4FA',
                  backgroundImage: MIHRA_CHAT_PATTERN,
                  backgroundRepeat: 'repeat',
                  backgroundSize: '220px 220px',
                }}
              >
                <div className="rounded-3xl bg-white/90 backdrop-blur-xs border border-slate-200/80 p-8 shadow-sm max-w-sm">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#312E81]">
                    <MessageCircle size={30} />
                  </div>
                  <h2 className="text-xl text-slate-800 font-black mb-1.5">مراسلات مِهرة</h2>
                  <p className="text-slate-500 text-xs leading-relaxed mb-3">
                    اختر محادثة للتنسيق المباشر بين المنشآت وكوادر الضيافة في صنعاء
                  </p>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-600">
                    <Lock size={11} className="text-[#0D9488]" />
                    <span>جميع المحادثات مشفرة بين الطرفين</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* قائمة إجراءات الرسالة العائمة في نفس موقع الرسالة بالضبط */}
      {activeMessage && activeRect && (() => {
        const isMine = activeMessage.sender_id === profile.id;
        const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
        const viewportW = typeof window !== 'undefined' ? window.innerWidth : 400;
        const estimatedMenuH = isMine ? 220 : 120;
        const gap = 10;
        const maxTop = Math.max(16, viewportH - activeRect.height - estimatedMenuH - gap - 16);
        const clampedTop = Math.min(Math.max(16, activeRect.top), maxTop);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md anim-overlay-fade"
            onClick={() => {
              if (!actionLoading) closeActionMenu();
            }}
          >
            <div
              dir="rtl"
              className={`fixed flex flex-col gap-2.5 ${isMine ? 'items-start' : 'items-end'}`}
              style={{
                top: `${clampedTop}px`,
                ...(isMine
                  ? { right: `${Math.max(12, viewportW - activeRect.right)}px` }
                  : { left: `${Math.max(12, activeRect.left)}px` }),
                maxWidth: 'calc(100vw - 24px)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* معاينة الرسالة المحددة في نفس مكانها الأصلي */}
              <div
                style={{ maxWidth: '82vw' }}
                className={`px-3.5 py-2 text-[14px] shadow-2xl ${
                  activeMessage.is_deleted
                    ? 'bg-white/95 text-slate-400 border border-dashed border-slate-300 rounded-2xl'
                    : isMine
                      ? 'bg-[#312E81] text-white rounded-2xl rounded-tr-sm ring-1 ring-white/20'
                      : 'bg-white text-slate-900 border border-slate-200 rounded-2xl rounded-tl-sm'
                }`}
              >
                {activeMessage.is_deleted ? (
                  <p className="flex items-center gap-1.5 text-[13px] italic">
                    <Ban size={14} className="shrink-0" />
                    <span>تم حذف هذه الرسالة</span>
                  </p>
                ) : (
                  <p className="leading-relaxed whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                    {activeMessage.body}
                  </p>
                )}
                <div className="flex items-center justify-end gap-1 mt-1 float-left mr-3 select-none">
                  {activeMessage.edited_at && !activeMessage.is_deleted && (
                    <span
                      className={`text-[10px] italic ${
                        isMine ? 'text-indigo-200/85' : 'text-slate-400'
                      }`}
                    >
                      تم التعديل
                    </span>
                  )}
                  <span
                    className={`text-[10px] ${
                      activeMessage.is_deleted
                        ? 'text-slate-400'
                        : isMine
                          ? 'text-indigo-200/90'
                          : 'text-slate-400'
                    }`}
                  >
                    {formatTime(activeMessage.created_at)}
                  </span>
                  {isMine && !activeMessage.is_deleted && (
                    <CheckCheck
                      size={14}
                      className={activeMessage.read_at ? 'text-sky-400' : 'text-indigo-200/80'}
                    />
                  )}
                </div>
                <div className="clear-both" />
              </div>

              {/* القائمة المنسدلة تحت الرسالة مباشرة */}
              <div className="w-56 overflow-hidden rounded-2xl bg-white/95 backdrop-blur-xl shadow-2xl border border-slate-200/80 divide-y divide-slate-200/80 anim-menu-spring">
                {!activeMessage.is_deleted && (
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(activeMessage.body);
                      closeActionMenu();
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 text-[15px] font-medium text-slate-800 hover:bg-slate-100/80 active:bg-slate-200/70 transition-colors"
                  >
                    <span>نسخ</span>
                    <Copy size={18} className="text-slate-500" />
                  </button>
                )}

                {isMine &&
                  !activeMessage.is_deleted &&
                  (canEditMessage(activeMessage, profile.id) ? (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => startEditingMessage(activeMessage)}
                      className="w-full flex items-center justify-between px-4 py-3 text-[15px] font-medium text-slate-800 hover:bg-slate-100/80 active:bg-slate-200/70 transition-colors"
                    >
                      <span className="flex flex-col items-start">
                        <span>تعديل</span>
                        <span className="text-[10px] font-normal text-slate-400">
                          متبقٍ {getRemainingEditMinutes(activeMessage)} د
                        </span>
                      </span>
                      <Pencil size={18} className="text-[#312E81]" />
                    </button>
                  ) : (
                    <div className="w-full flex items-center justify-between px-4 py-3 text-[13px] text-slate-400 cursor-not-allowed">
                      <span>انتهت مهلة التعديل</span>
                      <Pencil size={16} />
                    </div>
                  ))}

                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => handleDeleteForMe(activeMessage)}
                  className="w-full flex items-center justify-between px-4 py-3 text-[15px] font-medium text-rose-600 hover:bg-rose-50 active:bg-rose-100/70 transition-colors"
                >
                  <span>الحذف لدي</span>
                  <Trash2 size={18} className="text-rose-500" />
                </button>

                {isMine && !activeMessage.is_deleted && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleDeleteForEveryone(activeMessage)}
                    className="w-full flex items-center justify-between px-4 py-3 text-[15px] font-medium text-rose-600 hover:bg-rose-50 active:bg-rose-100/70 transition-colors"
                  >
                    <span>الحذف لدى الجميع</span>
                    <Ban size={18} className="text-rose-500" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* شاشة تعديل الرسالة بأسلوب واتساب */}
      {editingMessage && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/60 backdrop-blur-[3px] anim-overlay-fade"
          onClick={cancelEditing}
        >
          <div
            dir="rtl"
            className="fixed top-0 inset-x-0 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={cancelEditing}
              aria-label="إلغاء التعديل"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 active:scale-95 transition-all"
            >
              <X size={20} />
            </button>
            <div className="text-center">
              <p className="text-sm font-black">تعديل الرسالة</p>
              <p className="text-[11px] text-white/75">
                متبقٍ {getRemainingEditMinutes(editingMessage)} د للتعديل
              </p>
            </div>
            <div className="w-9" aria-hidden="true" />
          </div>

          {/* معاينة حية على اليمين (justify-start في RTL) */}
          <div
            dir="rtl"
            className="px-4 pb-4 flex justify-start anim-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="max-w-[82%] md:max-w-[66%] bg-[#312E81] text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-[14px] shadow-2xl ring-1 ring-white/15">
              <p className="leading-relaxed whitespace-pre-wrap break-words min-h-[20px]">
                {newMessage.trim() || editingMessage.body}
              </p>
              <div className="flex items-center justify-end gap-1 mt-1 float-left mr-3 select-none">
                <span className="text-[10px] italic text-indigo-200/85">تم التعديل</span>
                <span className="text-[10px] text-indigo-200/90">
                  {formatTime(editingMessage.created_at)}
                </span>
                <CheckCheck size={14} className="text-indigo-200/85" />
              </div>
              <div className="clear-both" />
            </div>
          </div>

          <div
            dir="rtl"
            className="bg-slate-900/90 backdrop-blur-md border-t border-white/10 px-3.5 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-end gap-2 anim-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-1 flex items-center rounded-3xl bg-white px-4 py-2 shadow-inner">
              <textarea
                ref={inputRef}
                rows={1}
                autoFocus
                value={newMessage}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  } else if (e.key === 'Escape') {
                    cancelEditing();
                  }
                }}
                placeholder="عدّل رسالتك..."
                className="w-full resize-none bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none max-h-28 leading-relaxed"
                dir="rtl"
              />
            </div>

            <button
              type="button"
              onClick={handleSend}
              disabled={!newMessage.trim() || newMessage.trim() === editingMessage.body.trim()}
              aria-label="حفظ التعديل"
              className={`flex h-11 w-11 items-center justify-center rounded-full shrink-0 transition-all duration-200 ${
                newMessage.trim() && newMessage.trim() !== editingMessage.body.trim()
                  ? 'bg-[#0D9488] text-white shadow-lg shadow-teal-900/40 hover:opacity-95 active:scale-90'
                  : 'bg-slate-700 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Check size={22} strokeWidth={2.8} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}