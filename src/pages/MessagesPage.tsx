import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Send, ArrowRight, MessageCircle, Loader2, Search, CheckCheck, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { Conversation, Message, Profile } from '@/types';

type ExtendedProfile = Profile & {
  business_name?: string | null;
};

type MessageWithSender = Message & {
  sender?: {
    id: string;
    full_name?: string | null;
    business_name?: string | null;
    avatar_url?: string | null;
  };
};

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
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [initializingDirectChat, setInitializingDirectChat] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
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

    // جلب البيانات العامة لأطراف المحادثات من public_profiles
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
        return { ...conv, lastMessage: lastMsgRes.data as Message | undefined, unreadCount: unreadRes.count || 0 };
      })
    );
    setConversations(withLast);
    setLoadingConversations(false);
    return withLast;
  }, [profile]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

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

  // الاستماع الفوري (Realtime) للرسائل الجديدة وتحديثات القراءة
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
              if (prev.find((m) => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });

            if (newMsg.sender_id !== profile.id) {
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
              prev.map((m) => (m.id === updatedMsg.id ? { ...m, read_at: updatedMsg.read_at } : m))
            );
          }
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

    // جلب بيانات مرسلي الرسائل من public_profiles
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
    loadMessages(selectedId);

    supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .eq('conversation_id', selectedId)
      .neq('sender_id', profile.id)
      .is('read_at', null)
      .then(() => loadConversations());
  }, [selectedId, profile, loadMessages, loadConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!newMessage.trim() || !selectedId || !profile || sending) return;
    setSending(true);
    setSendError(null);
    const body = newMessage.trim();
    setNewMessage('');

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
      setNewMessage(body);
      setSendError('تعذر إرسال الرسالة، يرجى المحاولة مرة أخرى.');
      setSending(false);
      return;
    }

    const currentProfile = profile as ExtendedProfile;
    const sentMsg: MessageWithSender = {
      ...(data as Message),
      sender: {
        id: profile.id,
        full_name: currentProfile.full_name,
        business_name: currentProfile.business_name,
        avatar_url: currentProfile.avatar_url,
      },
    };

    setMessages((prev) => {
      if (prev.find((m) => m.id === sentMsg.id)) return prev;
      return [...prev, sentMsg];
    });

    await supabase
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', selectedId);

    loadConversations();
    setSending(false);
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
    <div className="pb-20 md:pb-8">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <h1 className="text-xl font-black text-slate-800 mb-4">المراسلات والتنسيق</h1>

        {initializingDirectChat ? (
          <div className="card p-12 text-center">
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
          <div className="flex overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" style={{ height: 'calc(100vh - 200px)', minHeight: '500px' }}>
            {/* القائمة الجانبية للمحادثات */}
            <div className={`${selectedId ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 border-l border-slate-200 bg-white shrink-0`}>
              <div className="p-3 border-b border-slate-200/80 bg-[#EEF2FF]/60">
                <div className="relative">
                  <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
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
                    const unreadCount = (conv as Conversation & { unreadCount?: number }).unreadCount || 0;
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
                        <div className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white font-bold shrink-0 ${other?.avatar_url ? 'hidden' : ''}`}>
                          {displayName.charAt(0) || '?'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[15px] text-slate-800 truncate">{displayName}</span>
                            {conv.lastMessage && (
                              <span className={`text-[11px] shrink-0 ${unreadCount > 0 ? 'text-[#0D9488] font-bold' : 'text-slate-400'}`}>
                                {formatTime(conv.lastMessage.created_at)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p className="text-[13px] text-slate-500 truncate">
                              {conv.lastMessage
                                ? conv.lastMessage.sender_id === profile.id
                                  ? 'أنت: '
                                  : ''
                                : ''}
                              {conv.lastMessage?.body || conv.listing?.service_name || 'تنسيق شفت / خدمة'}
                            </p>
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
              <div className="flex flex-1 flex-col bg-[#F8FAFC]">
                {/* رأس المحادثة */}
                <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-2.5 bg-white shadow-2xs z-10">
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
                      className="h-10 w-10 rounded-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        e.currentTarget.nextElementSibling?.classList.remove('hidden');
                      }}
                    />
                  ) : null}
                  <div className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white font-bold ${otherUser?.avatar_url ? 'hidden' : ''}`}>
                    {otherDisplayName.charAt(0) || '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[15px] text-slate-800 truncate">{otherDisplayName}</p>
                    {selectedConv?.listing && (
                      <p className="text-[12px] text-[#0D9488] font-medium truncate">{selectedConv.listing.service_name}</p>
                    )}
                  </div>
                </div>

                {/* منطقة الرسائل */}
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
                  {loadingMessages ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 size={24} className="animate-spin text-[#312E81]" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center mt-10">
                      <div className="bg-[#EEF2FF] text-[#312E81] border border-indigo-200/70 text-xs font-medium px-4 py-2 rounded-lg shadow-2xs">
                        ابدأ المحادثة لتنسيق تفاصيل الشفت والموقع في صنعاء بكل وضوح.
                      </div>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.sender_id === profile.id;
                      const senderName =
                        msg.sender?.business_name ||
                        msg.sender?.full_name ||
                        (isMine ? getDisplayName(profile as ExtendedProfile) : otherDisplayName);

                      return (
                        <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[80%] md:max-w-[65%] px-3 py-1.5 text-[14px] shadow-2xs relative ${
                              isMine
                                ? 'bg-[#312E81] text-white rounded-2xl rounded-tl-sm'
                                : 'bg-white text-slate-900 border border-slate-200/70 rounded-2xl rounded-tr-sm'
                            }`}
                          >
                            {!isMine && (
                              <span className="text-[11px] font-bold text-[#0D9488] mb-1 block select-none">
                                {senderName}
                              </span>
                            )}
                            <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.body}</p>
                            <div className="flex items-center justify-end gap-1 mt-0.5 float-left mr-3">
                              <span className={`text-[10px] ${isMine ? 'text-indigo-200' : 'text-slate-400'}`}>
                                {formatTime(msg.created_at)}
                              </span>
                              {isMine && (
                                <CheckCheck
                                  size={14}
                                  className={msg.read_at ? 'text-teal-300' : 'text-indigo-300/70'}
                                />
                              )}
                            </div>
                            <div className="clear-both"></div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {sendError && (
                  <div className="bg-error-50 border-t border-error-200 px-4 py-2 flex items-center justify-between text-xs font-bold text-error-700">
                    <span className="flex items-center gap-1.5">
                      <AlertCircle size={14} />
                      {sendError}
                    </span>
                    <button type="button" onClick={() => setSendError(null)} className="underline">
                      إغلاق
                    </button>
                  </div>
                )}

                {/* صندوق الإدخال والإرسال */}
                <div className="bg-white border-t border-slate-200 px-4 py-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="اكتب رسالتك لتنسيق الشفت أو العمل..."
                    className="flex-1 rounded-full bg-slate-100 px-4 py-2.5 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#312E81]/20 border border-transparent focus:border-indigo-200"
                    dir="rtl"
                  />
                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={!newMessage.trim() || sending}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0D9488] text-white transition-colors hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed shrink-0 shadow-xs"
                  >
                    {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} className="rotate-180 -ml-1" />}
                  </button>
                </div>
              </div>
            ) : (
              <div className="hidden md:flex flex-1 flex-col items-center justify-center text-center bg-[#F8FAFC]">
                <MessageCircle size={56} className="text-[#312E81]/20 mb-4" />
                <h2 className="text-2xl text-slate-700 font-bold mb-2">مراسلات مِهرة</h2>
                <p className="text-slate-500 text-sm">اختر محادثة للتنسيق المباشر بين المنشآت وكوادر الضيافة في صنعاء</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}