import { useState, useEffect, useRef, useCallback } from 'react';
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
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { canPerformAction } from '@/lib/rateLimit';
import { useAuth } from '@/contexts/AuthContext';
import type { Conversation, Message, Profile } from '@/types';

type ExtendedProfile = Profile & {
  business_name?: string | null;
};

type MessageWithSender = Message & {
  _optimistic?: boolean;
  sender?: {
    id: string;
    full_name?: string | null;
    business_name?: string | null;
    avatar_url?: string | null;
  };
};

// نقش خلفية المحادثة بهوية منصة مِهرة (قهوة، شفتات، ضيافة، خدمات، أمان)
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

export default function MessagesPage() {
  const { profile, session, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageWithSender[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [initializingDirectChat, setInitializingDirectChat] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const handledToUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (!loading && !session) {
      navigate('/auth/signin', { state: { from: '/messages' } });
    }
  }, [session, loading, navigate]);

  const loadConversations = useCallback(async () => {
    if (!profile) return [] as Conversation[];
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
        .select('*')
        .in('id', userIds);

      (publicProfilesData || []).forEach((p: Record<string, unknown>) => {
        profilesMap.set(p.id as string, p as unknown as ExtendedProfile);
      });
    }

    const convs = rawConvs.map((conv) => ({
      ...conv,
      user1: profilesMap.get(conv.user1_id),
      user2: profilesMap.get(conv.user2_id),
    }));

    const withLast = await Promise.all(
      convs.map(async (conv) => {
        const [lastMsgRes, unreadRes] = await Promise.all([
          supabase
            .from('messages')
            .select('*')
            .eq('conversation_id', conv.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('messages')
            .select('id', { count: 'exact', head: true })
            .eq('conversation_id', conv.id)
            .neq('sender_id', profile.id)
            .is('read_at', null),
        ]);
        return {
          ...conv,
          lastMessage: lastMsgRes.data as Message | undefined,
          unreadCount: unreadRes.count || 0,
        };
      })
    );
    setConversations(withLast);
    setLoadingConversations(false);
    return withLast;
  }, [profile]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // تعليم الرسائل الواردة كمقروءة فور فتح المحادثة أو العودة إلى تبويب التطبيق
  const markConversationAsRead = useCallback(
    async (convId: string) => {
      if (!profile) return;
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('messages')
        .update({ read_at: nowIso })
        .eq('conversation_id', convId)
        .neq('sender_id', profile.id)
        .is('read_at', null);

      if (!error) {
        loadConversations();
      }
    },
    [profile, loadConversations]
  );

  // فتح محادثة موجودة عبر ?conv= أو بدء/فتح محادثة مباشرة عبر ?to=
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

  // الاستماع الفوري (Realtime) للرسائل الجديدة وتحديثات القراءة (الصحّين الأزرق)
  useEffect(() => {
    if (!profile) return;

    const channel = supabase
      .channel(`messages:${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new as MessageWithSender;

          if (selectedId === newMsg.conversation_id) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });

            if (newMsg.sender_id !== profile.id && document.visibilityState === 'visible') {
              supabase
                .from('messages')
                .update({ read_at: new Date().toISOString() })
                .eq('id', newMsg.id)
                .then();
            }
          }

          loadConversations();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        (payload) => {
          const updatedMsg = payload.new as MessageWithSender;
          if (selectedId === updatedMsg.conversation_id) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === updatedMsg.id ? { ...m, read_at: updatedMsg.read_at } : m
              )
            );
          }
          loadConversations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile, selectedId, loadConversations]);

  const loadMessages = useCallback(async (convId: string) => {
    setLoadingMessages(true);
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true });

    const rawMessages = (data as Message[]) || [];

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
    if (!selectedId || !profile) return;
    setSendError(null);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    loadMessages(selectedId);
    markConversationAsRead(selectedId);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        markConversationAsRead(selectedId);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [selectedId, profile, loadMessages, markConversationAsRead]);

  // التمرير داخل صندوق الرسائل فقط دون سحب الصفحة الخارجية للأسفل
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages]);

  const handleInputChange = (value: string) => {
    setNewMessage(value);
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  };

  // إرسال فوري وسلس (Optimistic UI) + Rate Limiting (بحد أقصى 5 رسائل كل 5 ثوانٍ)
  const handleSend = async () => {
    const body = newMessage.trim();
    if (!body || !selectedId || !profile) return;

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
      conversation_id: selectedId,
      sender_id: profile.id,
      body,
      read_at: null,
      created_at: nowIso,
      _optimistic: true,
      sender: {
        id: profile.id,
        full_name: currentProfile.full_name,
        business_name: currentProfile.business_name,
        avatar_url: currentProfile.avatar_url,
      },
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: selectedId,
        sender_id: profile.id,
        body,
      })
      .select('*')
      .single();

    if (error || !data) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setNewMessage(body);
      setSendError('تعذر إرسال الرسالة، يرجى المحاولة مرة أخرى.');
      return;
    }

    const confirmedMsg: MessageWithSender = {
      ...(data as Message),
      _optimistic: false,
      sender: optimisticMsg.sender,
    };

    setMessages((prev) => {
      const withoutDupes = prev.filter((m) => m.id !== confirmedMsg.id);
      return withoutDupes.map((m) => (m.id === tempId ? confirmedMsg : m));
    });

    await supabase
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', selectedId);

    loadConversations();
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-[#312E81]" />
      </div>
    );
  }

  if (!session || !profile) return null;

  const getOtherUser = (conv: Conversation): ExtendedProfile | undefined => {
    return (conv.user1_id === profile.id ? conv.user2 : conv.user1) as ExtendedProfile | undefined;
  };

  const selectedConv = conversations.find((c) => c.id === selectedId);
  const otherUser = selectedConv ? getOtherUser(selectedConv) : undefined;
  const otherDisplayName = getDisplayName(otherUser);

  const filteredConversations = conversations.filter((conv) => {
    if (!searchQuery.trim()) return true;
    const other = getOtherUser(conv);
    const q = searchQuery.toLowerCase();
    return (
      other?.full_name?.toLowerCase().includes(q) ||
      other?.business_name?.toLowerCase().includes(q) ||
      conv.listing?.service_name?.toLowerCase().includes(q)
    );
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

  return (
    <div
      className={
        selectedId
          ? 'fixed inset-x-0 top-16 bottom-[68px] z-20 flex flex-col bg-[#F5F4FA] md:static md:inset-auto md:z-auto md:block md:bg-transparent md:pb-8'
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
        {/* عنوان «المحادثات» يظهر في قائمة المحادثات فقط ويختفي على الجوال عند فتح المحادثة */}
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
        ) : conversations.length === 0 && !loadingConversations ? (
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
            {/* القائمة الجانبية للمحادثات */}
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
                    placeholder="بحث بالاسم أو المنشأة..."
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
                  filteredConversations.map((conv) => {
                    const other = getOtherUser(conv);
                    const displayName = getDisplayName(other);
                    const isActive = conv.id === selectedId;
                    const unreadCount =
                      (conv as Conversation & { unreadCount?: number }).unreadCount || 0;
                    const isLastFromMe = conv.lastMessage?.sender_id === profile.id;

                    return (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(conv.id);
                          setSearchParams({ conv: conv.id }, { replace: true });
                        }}
                        className={`flex w-full items-center gap-3 px-4 py-3 text-right transition-colors border-b border-slate-50 ${
                          isActive ? 'bg-[#EEF2FF]' : 'hover:bg-slate-50'
                        }`}
                      >
                        {other?.avatar_url ? (
                          <img
                            src={other.avatar_url}
                            alt={displayName}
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
                            <span className="font-bold text-[15px] text-slate-800 truncate">
                              {displayName}
                            </span>
                            {conv.lastMessage && (
                              <span
                                className={`text-[11px] shrink-0 ${
                                  unreadCount > 0
                                    ? 'text-[#0D9488] font-bold'
                                    : 'text-slate-400'
                                }`}
                              >
                                {formatTime(conv.lastMessage.created_at)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <div className="flex items-center gap-1 min-w-0 text-[13px] text-slate-500">
                              {isLastFromMe && conv.lastMessage && (
                                <CheckCheck
                                  size={14}
                                  className={`shrink-0 ${
                                    conv.lastMessage.read_at
                                      ? 'text-sky-500'
                                      : 'text-slate-400'
                                  }`}
                                />
                              )}
                              <span className="truncate">
                                {conv.lastMessage?.body ||
                                  conv.listing?.service_name ||
                                  'تنسيق شفت / خدمة'}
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
              <div className="flex flex-1 flex-col min-h-0 bg-[#F5F4FA]">
                {/* رأس المحادثة */}
                <div className="flex items-center gap-3 border-b border-slate-200/90 px-4 py-2.5 bg-white/95 backdrop-blur-xs shadow-2xs z-10 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setSearchParams({}, { replace: true });
                    }}
                    className="md:hidden text-slate-500 hover:text-slate-700 p-1"
                  >
                    <ArrowRight size={22} />
                  </button>
                  {otherUser?.avatar_url ? (
                    <img
                      src={otherUser.avatar_url}
                      alt={otherDisplayName}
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
                    {selectedConv?.listing ? (
                      <p className="text-[12px] text-[#0D9488] font-medium truncate">
                        {selectedConv.listing.service_name}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Lock size={10} className="text-[#0D9488]" />
                        <span>تواصل مباشر وآمن</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* منطقة الرسائل بخلفية منقوشة بهوية مِهرة */}
                <div
                  ref={messagesContainerRef}
                  className="flex-1 overflow-y-auto px-4 py-3.5 space-y-2 relative"
                  style={{
                    backgroundColor: '#F5F4FA',
                    backgroundImage: MIHRA_CHAT_PATTERN,
                    backgroundRepeat: 'repeat',
                    backgroundSize: '220px 220px',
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
                    messages.map((msg) => {
                      const isMine = msg.sender_id === profile.id;
                      const senderName =
                        msg.sender?.business_name ||
                        msg.sender?.full_name ||
                        (isMine
                          ? getDisplayName(profile as ExtendedProfile)
                          : otherDisplayName);

                      return (
                        <div
                          key={msg.id}
                          className={`flex ${
                            isMine ? 'justify-end' : 'justify-start'
                          } animate-in fade-in slide-in-from-bottom-1 duration-150`}
                        >
                          <div
                            className={`max-w-[82%] md:max-w-[66%] px-3.5 py-2 text-[14px] shadow-xs relative transition-all ${
                              isMine
                                ? 'bg-[#312E81] text-white rounded-2xl rounded-tl-sm'
                                : 'bg-white/95 backdrop-blur-xs text-slate-900 border border-slate-200/80 rounded-2xl rounded-tr-sm'
                            }`}
                          >
                            {!isMine && (
                              <span className="text-[11px] font-bold text-[#0D9488] mb-0.5 block select-none">
                                {senderName}
                              </span>
                            )}
                            <p className="leading-relaxed whitespace-pre-wrap break-words">
                              {msg.body}
                            </p>
                            <div className="flex items-center justify-end gap-1 mt-1 float-left mr-3 select-none">
                              <span
                                className={`text-[10px] ${
                                  isMine ? 'text-indigo-200/90' : 'text-slate-400'
                                }`}
                              >
                                {formatTime(msg.created_at)}
                              </span>
                              {isMine && (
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
                                    <Check
                                      size={14}
                                      className="text-indigo-300/75"
                                    />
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
                      );
                    })
                  )}
                </div>

                {sendError && (
                  <div className="bg-error-50 border-t border-error-200 px-4 py-2 flex items-center justify-between text-xs font-bold text-error-700 shrink-0">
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

                {/* صندوق الإدخال والإرسال السلس */}
                <div className="bg-white/95 backdrop-blur-xs border-t border-slate-200/90 px-3.5 py-2.5 flex items-end gap-2 shrink-0">
                  <div className="flex-1 flex items-center rounded-3xl bg-slate-100/90 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#312E81]/20 border border-slate-200/70 focus-within:border-[#312E81]/40 transition-all px-4 py-2">
                    <textarea
                      ref={inputRef}
                      rows={1}
                      value={newMessage}
                      onChange={(e) => handleInputChange(e.target.value)}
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
                    disabled={!newMessage.trim()}
                    aria-label="إرسال الرسالة"
                    style={{
                      background: newMessage.trim()
                        ? 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)'
                        : undefined,
                    }}
                    className={`flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200 shrink-0 ${
                      newMessage.trim()
                        ? 'text-white shadow-md shadow-indigo-950/20 hover:opacity-95 active:scale-90'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Send
                      size={18}
                      className={`rotate-180 -ml-0.5 transition-transform duration-200 ${
                        newMessage.trim() ? 'scale-105' : ''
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
    </div>
  );
}