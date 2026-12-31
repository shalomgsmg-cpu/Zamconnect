import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Sparkles,
  Send,
  Loader2,
  RotateCcw,
  Copy,
  Check,
  AlertCircle,
  PenLine,
  Briefcase,
  BookOpen,
} from 'lucide-react';
import { ProfileRecord } from '../lib/supabase.ts';

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  error?: boolean;
  isGreeting?: boolean;
}

interface ShalomgAssistantScreenProps {
  currentUser: ProfileRecord;
  onBack: () => void;
}

const WELCOME_GREETING_TEXT =
  "Hi, I'm SHALOMG Assistant, your personal assistant in ZamConnect. How can I help you today?";

const SUGGESTED_QUESTIONS: {
  text: string;
  icon: React.ReactNode;
}[] = [
  {
    text: 'Help me write a post',
    icon: <PenLine className="w-3.5 h-3.5" />,
  },
  {
    text: 'Give me business ideas in Lusaka',
    icon: <Briefcase className="w-3.5 h-3.5" />,
  },
  {
    text: 'Help me with homework',
    icon: <BookOpen className="w-3.5 h-3.5" />,
  },
];

const STORAGE_KEY_PREFIX = 'zamconnect_shalomg_assistant_v1_';

function createWelcomeMessage(): AssistantChatMessage {
  return {
    id: 'shalomg_welcome_greeting',
    role: 'assistant',
    text: WELCOME_GREETING_TEXT,
    createdAt: new Date().toISOString(),
    isGreeting: true,
  };
}

function loadSavedMessages(userId: string): AssistantChatMessage[] {
  if (typeof window === 'undefined' || !userId.trim()) {
    return [createWelcomeMessage()];
  }
  try {
    const raw = window.localStorage.getItem(
      `${STORAGE_KEY_PREFIX}${userId.trim().toLowerCase()}`
    );
    if (!raw) return [createWelcomeMessage()];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createWelcomeMessage()];
    }
    return parsed as AssistantChatMessage[];
  } catch {
    return [createWelcomeMessage()];
  }
}

function saveMessages(userId: string, messages: AssistantChatMessage[]): void {
  if (typeof window === 'undefined' || !userId.trim()) return;
  try {
    window.localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${userId.trim().toLowerCase()}`,
      JSON.stringify(messages.slice(-50))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export const ZamConnectAssistantLogo: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({
  size = 'md',
}) => {
  const dims =
    size === 'sm'
      ? 'w-7 h-7 text-xs'
      : size === 'lg'
      ? 'w-14 h-14 text-2xl'
      : 'w-9 h-9 text-sm';

  return (
    <span className="relative inline-flex items-center justify-center shrink-0">
      <span
        className={`${dims} rounded-full p-[2px] bg-gradient-to-tr from-[#6366f1] via-[#8b5cf6] to-[#3b82f6] shadow-md shadow-indigo-500/30 flex items-center justify-center`}
      >
        <span className="w-full h-full rounded-full bg-[#09090b] flex items-center justify-center font-black tracking-tighter text-white">
          <span className="bg-gradient-to-tr from-[#fe2c55] via-[#a855f7] to-[#3b82f6] bg-clip-text text-transparent">
            Z
          </span>
        </span>
      </span>
      <span
        className={`absolute -bottom-0.5 -right-0.5 rounded-full bg-gradient-to-tr from-[#6366f1] to-[#3b82f6] text-white flex items-center justify-center border border-[#09090b] ${
          size === 'lg' ? 'w-5 h-5' : 'w-3.5 h-3.5'
        }`}
      >
        <Sparkles className={size === 'lg' ? 'w-3 h-3' : 'w-2 h-2'} />
      </span>
    </span>
  );
};

export const ShalomgAssistantScreen: React.FC<ShalomgAssistantScreenProps> = ({
  currentUser,
  onBack,
}) => {
  const [messages, setMessages] = useState<AssistantChatMessage[]>(() =>
    loadSavedMessages(currentUser.id)
  );
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setMessages(loadSavedMessages(currentUser.id));
  }, [currentUser.id]);

  useEffect(() => {
    saveMessages(currentUser.id, messages);
  }, [currentUser.id, messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    const userMsg: AssistantChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const assistantMsgId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const placeholderAssistantMsg: AssistantChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      text: '',
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [
      ...messages.filter((m) => !m.error && !m.isGreeting),
      userMsg,
    ];
    setMessages([...messages, userMsg, placeholderAssistantMsg]);
    setInput('');
    setSending(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 20000);

    try {
      const response = await fetch('/api/shalomg-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          userName: currentUser.full_name || currentUser.username,
          messages: nextHistory.map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || contentType.includes('application/json')) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          data?.error ||
            `SHALOMG Assistant request failed (${response.status}).`
        );
      }

      if (!response.body) {
        throw new Error('Empty response stream from SHALOMG Assistant.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';
      let streamError = '';

      const processSseBlock = (block: string) => {
        const lines = block.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr) as {
              type?: string;
              text?: string;
              error?: string;
            };
            if (parsed.type === 'delta' && parsed.text) {
              accumulated += parsed.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, text: accumulated } : m
                )
              );
            } else if (parsed.type === 'done' && parsed.text && !accumulated) {
              accumulated = parsed.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, text: accumulated } : m
                )
              );
            } else if (parsed.type === 'error') {
              streamError =
                parsed.error ||
                'SHALOMG Assistant could not answer right now.';
            }
          } catch {
            // ignore malformed SSE chunk
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const evt of events) {
          processSseBlock(evt);
        }
      }

      if (buffer.trim()) {
        processSseBlock(buffer);
      }

      if (streamError) {
        throw new Error(streamError);
      }

      if (!accumulated.trim()) {
        throw new Error(
          'SHALOMG Assistant did not receive a reply. Please try again.'
        );
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError' && !timedOut) {
        return;
      }
      const errMsg = timedOut
        ? 'Request timed out. Please try again.'
        : err instanceof Error
        ? err.message
        : 'Could not reach SHALOMG Assistant. Please try again.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: errMsg,
                error: true,
              }
            : m
        )
      );
    } finally {
      window.clearTimeout(timeoutId);
      setSending(false);
      abortRef.current = null;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const handleClearChat = () => {
    if (sending) {
      abortRef.current?.abort();
      setSending(false);
    }
    setMessages([createWelcomeMessage()]);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // ignore clipboard block
    }
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');

  return (
    <div className="fixed inset-0 z-[60] bg-[#0b1017] text-white flex flex-col">
      {/* Subtle ambient purple-blue gradient at top */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-56 bg-gradient-to-b from-[#6366f1]/15 via-[#8b5cf6]/5 to-transparent" />

      {/* Top WhatsApp Meta AI-style Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-3 sm:px-5 h-14 border-b border-white/10 bg-[#090d14]/95 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-9 h-9 rounded-full hover:bg-white/10 text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <ZamConnectAssistantLogo size="md" />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                SHALOMG Assistant
              </h1>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#6366f1]/30 to-[#3b82f6]/30 text-[10px] font-bold text-indigo-200 border border-indigo-400/30 shrink-0">
                AI
              </span>
            </div>
            <p className="text-[11px] text-zinc-300 truncate flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)] shrink-0"
                aria-hidden="true"
              />
              <span>Your personal AI assistant</span>
            </p>
          </div>
        </div>

        {hasUserMessages && (
          <button
            type="button"
            onClick={handleClearChat}
            aria-label="New chat"
            title="New chat"
            className="min-h-[34px] px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-xs font-semibold text-zinc-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>
        )}
      </header>

      {/* Suggested Questions Always Pinned at Top */}
      <div className="relative z-10 border-b border-white/10 bg-[#0b1017]/90 px-3 sm:px-5 py-2.5 shrink-0">
        <div className="max-w-3xl mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q.text}
              type="button"
              disabled={sending}
              onClick={() => sendPrompt(q.text)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#161b26] hover:bg-[#1e2636] border border-indigo-400/20 text-xs font-semibold text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <span className="text-indigo-400 shrink-0">{q.icon}</span>
              <span>{q.text}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Area */}
      <div className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-5 py-4">
        <div className="max-w-3xl mx-auto flex flex-col gap-3">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isStreamingPlaceholder =
              !isUser && !msg.text && !msg.error && sending;

            if (isUser) {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[84%] sm:max-w-[72%] rounded-2xl rounded-br-sm bg-gradient-to-tr from-[#5b5bf0] to-[#3b82f6] text-white px-4 py-2.5 text-sm leading-relaxed break-words shadow-md">
                    {msg.text}
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex items-start gap-2.5">
                <div className="mt-0.5 shrink-0">
                  <ZamConnectAssistantLogo size="sm" />
                </div>
                <div className="max-w-[86%] sm:max-w-[76%] flex flex-col items-start gap-1">
                  <div
                    className={`rounded-2xl rounded-tl-sm px-4 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap border ${
                      msg.error
                        ? 'bg-red-500/10 border-red-500/30 text-red-200'
                        : 'bg-[#151b26] border-white/10 text-zinc-100'
                    }`}
                  >
                    {isStreamingPlaceholder ? (
                      <div className="flex items-center gap-1.5 py-1 text-indigo-300">
                        <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.2s]" />
                        <span className="w-2 h-2 rounded-full bg-violet-400 animate-bounce [animation-delay:-0.1s]" />
                        <span className="w-2 h-2 rounded-full bg-sky-400 animate-bounce" />
                      </div>
                    ) : msg.error ? (
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        <span>{msg.text}</span>
                      </div>
                    ) : (
                      msg.text
                    )}
                  </div>

                  {!msg.error &&
                    !msg.isGreeting &&
                    msg.text &&
                    !isStreamingPlaceholder && (
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer transition-colors"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    )}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Message Composer */}
      <form
        onSubmit={handleSubmit}
        className="relative z-10 border-t border-white/10 bg-[#090d14] px-3 sm:px-5 py-3 shrink-0"
      >
        <div className="max-w-3xl mx-auto flex items-center gap-2.5">
          <div className="flex-1 min-w-0 relative flex items-center">
            <Sparkles className="w-4 h-4 text-indigo-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              maxLength={1500}
              placeholder="Ask SHALOMG Assistant anything..."
              className="w-full min-h-[46px] rounded-full bg-[#151b26] border border-white/10 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#6366f1]"
            />
          </div>
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="Send message to SHALOMG Assistant"
            className="w-11 h-11 rounded-full bg-gradient-to-tr from-[#6366f1] via-[#8b5cf6] to-[#3b82f6] hover:opacity-95 disabled:from-zinc-800 disabled:via-zinc-800 disabled:to-zinc-800 disabled:text-zinc-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-indigo-500/25 transition-all cursor-pointer"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
