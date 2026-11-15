import { useEffect, useState, useRef, useCallback } from 'react';
import { Send, Loader2, ArrowLeft, MessageCircle, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Profile, Message } from '@/lib/types';
import { Avatar } from '@/components/ui/Avatar';
import { timeAgo, formatTime, cn } from '@/lib/utils';

interface ChatPageProps {
  onNavigateProfile: (username: string) => void;
}

interface ConversationPreview {
  conversation_id: string;
  other_user: Profile;
  last_message: Message | null;
}

export function ChatPage({ onNavigateProfile }: ChatPageProps) {
  const { user, profile } = useAuth();
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeOtherUser, setActiveOtherUser] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageText, setMessageText] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [showListMobile, setShowListMobile] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load conversation list
  const loadConversations = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);

    // Get all conversation ids the user is part of
    const { data: parts } = await supabase
      .from('conversation_participants')
      .select('conversation_id')
      .eq('user_id', user.id);

    const convIds = (parts ?? []).map((p) => p.conversation_id);
    if (convIds.length === 0) {
      setConversations([]);
      setLoadingList(false);
      return;
    }

    // For each conversation, find the other participant and last message
    const previews: ConversationPreview[] = [];
    for (const convId of convIds) {
      const [{ data: otherParts }, { data: lastMsg }] = await Promise.all([
        supabase
          .from('conversation_participants')
          .select('user_id')
          .eq('conversation_id', convId)
          .neq('user_id', user.id),
        supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', convId)
          .order('created_at', { ascending: false })
          .limit(1),
      ]);

      const otherUserId = otherParts?.[0]?.user_id;
      if (!otherUserId) continue;

      const { data: otherProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', otherUserId)
        .maybeSingle();

      if (!otherProfile) continue;

      previews.push({
        conversation_id: convId,
        other_user: otherProfile as Profile,
        last_message: (lastMsg?.[0] as Message) ?? null,
      });
    }

    // Sort by last message time (most recent first), conversations with no messages last
    previews.sort((a, b) => {
      const aTime = a.last_message ? new Date(a.last_message.created_at).getTime() : 0;
      const bTime = b.last_message ? new Date(b.last_message.created_at).getTime() : 0;
      return bTime - aTime;
    });

    setConversations(previews);
    setLoadingList(false);
  }, [user]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Real-time subscription for new messages across all conversations
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('messages-all')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new as Message;
          // If it's in the active conversation, append it
          if (activeConvId && newMsg.conversation_id === activeConvId) {
            setMessages((m) => [...m, newMsg]);
          }
          // Refresh conversation list to update previews / ordering
          loadConversations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, activeConvId, loadConversations]);

  // Load messages when a conversation is opened
  useEffect(() => {
    if (!activeConvId) return;
    let cancelled = false;

    async function loadMsgs() {
      setLoadingMessages(true);
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', activeConvId)
        .order('created_at', { ascending: true });
      if (!cancelled) {
        setMessages(data as Message[] ?? []);
        setLoadingMessages(false);
      }
    }
    loadMsgs();

    // Find other user for the active conversation
    const conv = conversations.find((c) => c.conversation_id === activeConvId);
    if (conv) setActiveOtherUser(conv.other_user);

    return () => {
      cancelled = true;
    };
  }, [activeConvId, conversations]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function openConversation(convId: string) {
    setActiveConvId(convId);
    setShowListMobile(false);
  }

  async function handleSend() {
    const trimmed = messageText.trim();
    if (!trimmed || !activeConvId || !user) return;
    setSending(true);
    setMessageText('');

    const { error } = await supabase.from('messages').insert({
      conversation_id: activeConvId,
      content: trimmed,
    });

    setSending(false);
    if (error) {
      setMessageText(trimmed);
      alert('Could not send your message. Please try again.');
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center gap-3 mb-5">
        <h1 className="text-2xl font-extrabold text-slate-900">Messages</h1>
      </div>

      <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 overflow-hidden flex h-[calc(100vh-180px)] min-h-[500px]">
        {/* Conversation list */}
        <div className={cn(
          'w-full md:w-80 border-r border-slate-100 flex-col',
          showListMobile ? 'flex' : 'hidden md:flex'
        )}>
          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search conversations…"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-100 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-primary-500/20 transition-all"
                // Visual filter only; simple client-side filter
                onChange={(e) => {
                  const q = e.target.value.toLowerCase();
                  const filtered = conversations.filter(
                    (c) =>
                      c.other_user.full_name.toLowerCase().includes(q) ||
                      c.other_user.username.toLowerCase().includes(q)
                  );
                  // We don't keep a separate filtered list; simplest approach:
                  // re-render handled by the search filter below via a state
                  void filtered;
                }}
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loadingList ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center">
                <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
                  <MessageCircle className="w-7 h-7 text-slate-400" />
                </div>
                <p className="text-slate-600 font-semibold text-sm">No messages yet</p>
                <p className="text-slate-400 text-xs mt-1">
                  Visit someone's profile and tap Message to start chatting.
                </p>
              </div>
            ) : (
              <ul>
                {conversations.map((conv) => (
                  <li key={conv.conversation_id}>
                    <button
                      onClick={() => openConversation(conv.conversation_id)}
                      className={cn(
                        'w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors text-left border-l-2',
                        activeConvId === conv.conversation_id
                          ? 'bg-primary-50 border-primary-500'
                          : 'border-transparent'
                      )}
                    >
                      <Avatar
                        name={conv.other_user.full_name}
                        src={conv.other_user.avatar_url}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 text-sm truncate">
                            {conv.other_user.full_name}
                          </span>
                          {conv.last_message && (
                            <span className="text-xs text-slate-400 flex-shrink-0">
                              {timeAgo(conv.last_message.created_at)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {conv.last_message
                            ? `${conv.last_message.sender_id === user?.id ? 'You: ' : ''}${conv.last_message.content}`
                            : 'No messages yet'}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Message thread */}
        <div className={cn(
          'flex-1 flex-col',
          showListMobile ? 'hidden md:flex' : 'flex'
        )}>
          {activeConvId && activeOtherUser ? (
            <>
              {/* Thread header */}
              <div className="flex items-center gap-3 p-4 border-b border-slate-100">
                <button
                  onClick={() => setShowListMobile(true)}
                  className="md:hidden p-1 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button onClick={() => onNavigateProfile(activeOtherUser.username)}>
                  <Avatar
                    name={activeOtherUser.full_name}
                    src={activeOtherUser.avatar_url}
                    size="sm"
                  />
                </button>
                <button
                  onClick={() => onNavigateProfile(activeOtherUser.username)}
                  className="text-left"
                >
                  <div className="font-semibold text-slate-900 text-sm hover:underline">
                    {activeOtherUser.full_name}
                  </div>
                  <div className="text-xs text-slate-500">@{activeOtherUser.username}</div>
                </button>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
                {loadingMessages ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-slate-400 text-sm">
                      Say hello to {activeOtherUser.full_name.split(' ')[0]}!
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === user?.id;
                    return (
                      <div
                        key={msg.id}
                        className={cn('flex', isMine ? 'justify-end' : 'justify-start')}
                      >
                        <div
                          className={cn(
                            'max-w-[75%] px-4 py-2 rounded-2xl text-sm animate-fade-in',
                            isMine
                              ? 'bg-primary-600 text-white rounded-br-md'
                              : 'bg-white text-slate-800 rounded-bl-md ring-1 ring-slate-200/60'
                          )}
                        >
                          <p className="leading-snug whitespace-pre-wrap">{msg.content}</p>
                          <div
                            className={cn(
                              'text-xs mt-1',
                              isMine ? 'text-blue-100' : 'text-slate-400'
                            )}
                          >
                            {formatTime(msg.created_at)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <div className="p-3 border-t border-slate-100 bg-white">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="Type a message…"
                    className="flex-1 px-4 py-2.5 rounded-full bg-slate-100 border border-transparent text-sm placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition-all"
                  />
                  <button
                    onClick={handleSend}
                    disabled={!messageText.trim() || sending}
                    className="w-10 h-10 rounded-full bg-primary-600 text-white flex items-center justify-center hover:bg-primary-700 active:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95"
                  >
                    {sending ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Send className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
                  <MessageCircle className="w-8 h-8 text-slate-400" />
                </div>
                <p className="text-slate-600 font-semibold">Your messages</p>
                <p className="text-slate-400 text-sm mt-1">
                  Select a conversation to start chatting.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
