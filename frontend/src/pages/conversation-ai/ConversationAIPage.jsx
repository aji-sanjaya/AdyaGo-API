import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import AiChartBlock, { tryParseChartSpec } from './AiChartBlock';
import {
  Send,
  Bot,
  User,
  Trash2,
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  Database,
  AlertCircle,
  ShoppingCart,
  Building2,
  FileText,
  Package,
  ArrowUpRight,
  ChevronDown,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import ModuleLayout from '../../layouts/ModuleLayout';
import { aiApi } from '../../api/ai';

const STORAGE_KEY = 'adyago_ai_history';

const PROMPT_STARTERS = [
  {
    category: 'Purchase Orders',
    prompt: 'Show the 5 most recent Purchase Orders with vendor and status',
    icon: ShoppingCart,
    badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/25',
    badgeClassLight: 'bg-indigo-50 text-indigo-600 border-indigo-200/80',
  },
  {
    category: 'Vendors',
    prompt: 'Search vendors matching Adya',
    icon: Building2,
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/25',
    badgeClassLight: 'bg-cyan-50 text-cyan-600 border-cyan-200/80',
  },
  {
    category: 'Requisitions',
    prompt: 'How many Purchase Requisitions are currently in Draft status?',
    icon: FileText,
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
    badgeClassLight: 'bg-amber-50 text-amber-600 border-amber-200/80',
  },
  {
    category: 'Products',
    prompt: 'Search products containing bearing',
    icon: Package,
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
    badgeClassLight: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
  },
];

function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory(messages) {
  try {
    const trimmed = messages.slice(-50);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

function formatMessageTime(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

function getUserInitials(name) {
  if (!name) return '';
  const cleaned = String(name).replace(/[^a-zA-Z0-9\s._-]/g, '').trim();
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

function CodeBlock({ language, code, isDark }) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    if (!code || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div
      className={`my-2.5 rounded-xl border overflow-hidden ${
        isDark
          ? 'bg-slate-950/90 border-slate-800'
          : 'bg-slate-900 border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-slate-900/90 border-b border-slate-800 text-[11px] font-mono text-slate-400">
        <span className="uppercase tracking-wider">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
        >
          {copied ? (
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
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs font-mono text-slate-100 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function ConversationAIPage() {
  const { isDark } = useTheme();
  const { session } = useAuth();

  const [messages, setMessages] = useState(() => loadHistory());
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedMsgIdx, setCopiedMsgIdx] = useState(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  const scrollContainerRef = useRef(null);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  const userName =
    session?.user?.name ||
    session?.user?.username ||
    session?.credentials?.username ||
    '';
  const userInitials = useMemo(() => getUserInitials(userName), [userName]);

  const scrollToBottom = (smooth = true) => {
    const el = scrollContainerRef.current;
    if (el && typeof el.scrollTo === 'function') {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    } else {
      bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }
    setShowScrollToBottom(false);
  };

  useEffect(() => {
    scrollToBottom(true);
  }, [messages, loading]);

  useEffect(() => {
    saveHistory(messages);
  }, [messages]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollToBottom(distFromBottom > 140);
  };

  const autoResizeTextarea = (el) => {
    if (!el) return;
    el.style.height = '46px';
    const nextHeight = Math.max(46, Math.min(el.scrollHeight, 168));
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 168 ? 'auto' : 'hidden';
  };

  const buildApiHistory = (msgList) =>
    msgList
      .filter((m) => !m.isError)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

  const sendMessage = async (overrideText) => {
    const candidate = typeof overrideText === 'string' ? overrideText : input;
    const text = candidate.trim();
    if (!text || loading) return;

    const historyForAPI = buildApiHistory(messages);
    const userMsg = {
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (typeof overrideText !== 'string') {
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = '46px';
        textareaRef.current.style.overflowY = 'hidden';
      }
    }
    setConfirmClear(false);
    setLoading(true);

    try {
      const res = await aiApi.chat(text, historyForAPI);
      const assistantMsg = {
        role: 'assistant',
        content: res.data.reply,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errMsg =
        err?.response?.data?.error ||
        'Failed to reach the AI service. Please verify Ollama is running.';
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: errMsg,
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateOrRetry = async (assistantIndex) => {
    if (loading) return;

    // Locate the preceding user message before this assistant/error message
    let userIdx = -1;
    for (let i = assistantIndex - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx === -1) return;

    const promptText = messages[userIdx].content;
    const truncatedHistory = buildApiHistory(messages.slice(0, userIdx));

    // Remove the previous assistant/error response before re-querying
    setMessages((prev) => prev.slice(0, assistantIndex));
    setLoading(true);

    try {
      const res = await aiApi.chat(promptText, truncatedHistory);
      const assistantMsg = {
        role: 'assistant',
        content: res.data.reply,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errMsg =
        err?.response?.data?.error ||
        'Failed to reach the AI service. Please verify Ollama is running.';
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: errMsg,
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyMessage = async (idx, content) => {
    if (!content || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgIdx(idx);
      setTimeout(() => {
        setCopiedMsgIdx((prev) => (prev === idx ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearHistory = () => {
    setMessages([]);
    setConfirmClear(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const dotPatternStyle = {
    backgroundImage: isDark
      ? 'radial-gradient(rgba(148, 163, 184, 0.1) 1px, transparent 1px)'
      : 'radial-gradient(rgba(100, 116, 139, 0.14) 1px, transparent 1px)',
    backgroundSize: '20px 20px',
  };

  return (
    <ModuleLayout pageTitle="Conversation AI" rootMenuId={1000030} rootMenuName="Dashboard">
      <div
        className={`relative flex flex-col w-full h-[calc(100vh-116px)] sm:h-[calc(100vh-128px)] min-h-[560px] rounded-2xl border overflow-hidden transition-colors ${
          isDark
            ? 'bg-slate-950/90 border-slate-800/90 shadow-2xl shadow-black/40'
            : 'bg-slate-50/90 border-slate-200/90 shadow-xl shadow-slate-200/60'
        }`}
      >
        {/* Top Ambient Glow */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b ${
            isDark
              ? 'from-indigo-500/10 via-cyan-500/5 to-transparent'
              : 'from-indigo-500/5 via-cyan-500/5 to-transparent'
          }`}
        />

        {/* Frosted Glass Header Bar */}
        <div
          className={`relative z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b backdrop-blur-md ${
            isDark
              ? 'bg-slate-900/80 border-slate-800/80'
              : 'bg-white/85 border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/20 flex-shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1
                  className={`text-sm font-semibold tracking-tight ${
                    isDark ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  AdyaGo AI
                </h1>
                <span
                  className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold border ${
                    isDark
                      ? 'bg-slate-800/90 border-slate-700 text-cyan-400'
                      : 'bg-cyan-50 border-cyan-200 text-cyan-700'
                  }`}
                >
                  Qwen 3.5
                </span>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>iDempiere ERP Assistant</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <div
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-medium ${
                isDark
                  ? 'bg-slate-900/80 border-slate-800 text-slate-300'
                  : 'bg-slate-100/80 border-slate-200 text-slate-600'
              }`}
            >
              <Database className="w-3.5 h-3.5 text-cyan-400" />
              <span>Read-Only ERP</span>
            </div>

            {messages.length > 0 && (
              <span
                className={`hidden sm:inline-flex items-center px-2 py-1 rounded-xl border font-mono text-[10px] font-semibold ${
                  isDark
                    ? 'bg-slate-900/70 border-slate-800 text-slate-400'
                    : 'bg-white border-slate-200 text-slate-500'
                }`}
              >
                {messages.length} {messages.length === 1 ? 'msg' : 'msgs'}
              </span>
            )}

            {messages.length > 0 && (
              <AnimatePresence mode="wait" initial={false}>
                {confirmClear ? (
                  <motion.div
                    key="confirm-clear"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.14 }}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-xs ${
                      isDark
                        ? 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    <span className="text-[11px] font-medium px-1">Confirm?</span>
                    <button
                      type="button"
                      onClick={clearHistory}
                      title="Confirm clear chat"
                      className="p-1 rounded-lg bg-rose-500 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      title="Cancel"
                      className={`p-1 rounded-lg transition-colors cursor-pointer ${
                        isDark
                          ? 'hover:bg-slate-800 text-slate-300'
                          : 'hover:bg-rose-100 text-rose-600'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </motion.div>
                ) : (
                  <motion.button
                    key="clear-btn"
                    type="button"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setConfirmClear(true)}
                    disabled={loading}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      isDark
                        ? 'bg-slate-800/70 border-slate-700/80 text-slate-300 hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10'
                        : 'bg-white border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Clear chat</span>
                  </motion.button>
                )}
              </AnimatePresence>
            )}
          </div>
        </div>

        {/* Messages Viewport */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          style={dotPatternStyle}
          className="relative flex-1 overflow-y-auto px-4 sm:px-6 py-6"
        >
          {messages.length === 0 ? (
            /* Modern Empty / Welcome Stage */
            <div className="min-h-full flex flex-col items-center justify-center w-full max-w-5xl mx-auto py-6">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: 'easeOut' }}
                className="flex flex-col items-center text-center"
              >
                <div className="relative mb-5">
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 blur-2xl opacity-25" />
                  <div
                    className={`relative w-16 h-16 rounded-2xl border flex items-center justify-center shadow-lg ${
                      isDark
                        ? 'bg-slate-900/95 border-slate-800 text-cyan-400'
                        : 'bg-white border-slate-200 text-indigo-600'
                    }`}
                  >
                    <Bot className="w-8 h-8" />
                  </div>
                </div>

                <h2
                  className={`text-lg sm:text-xl font-semibold tracking-tight ${
                    isDark ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  {userName ? `Welcome back, ${userName}` : 'Welcome to AdyaGo AI'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-xl leading-relaxed">
                  Ask questions about Purchase Orders, Requisitions, Vendors, and Products directly from iDempiere.
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, delay: 0.06, ease: 'easeOut' }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mt-7"
              >
                {PROMPT_STARTERS.map((item) => {
                  const IconComp = item.icon;
                  return (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() => sendMessage(item.prompt)}
                      className={`group text-left p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                        isDark
                          ? 'bg-slate-900/80 border-slate-800/90 hover:border-cyan-500/40 hover:bg-slate-900 shadow-sm'
                          : 'bg-white/95 border-slate-200/90 hover:border-indigo-300 hover:shadow-md shadow-sm'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                            isDark ? item.badgeClass : item.badgeClassLight
                          }`}
                        >
                          <IconComp className="w-3.5 h-3.5" />
                          <span>{item.category}</span>
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-cyan-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                      </div>
                      <p
                        className={`text-xs leading-relaxed ${
                          isDark
                            ? 'text-slate-300 group-hover:text-slate-100'
                            : 'text-slate-600 group-hover:text-slate-900'
                        }`}
                      >
                        {item.prompt}
                      </p>
                    </button>
                  );
                })}
              </motion.div>
            </div>
          ) : (
            /* Conversation Stream */
            <div className="w-full space-y-5">
              {messages.map((msg, i) => (
                <MessageBubble
                  key={`${msg.role}-${i}`}
                  message={msg}
                  index={i}
                  isLatest={i === messages.length - 1}
                  loading={loading}
                  isDark={isDark}
                  userName={userName}
                  userInitials={userInitials}
                  copied={copiedMsgIdx === i}
                  onCopy={() => handleCopyMessage(i, msg.content)}
                  onRegenerate={() => handleRegenerateOrRetry(i)}
                />
              ))}

              {/* Animated Thinking State */}
              {loading && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className="flex items-start gap-3"
                >
                  <div className="flex-shrink-0 w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/20 animate-pulse">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div
                    className={`rounded-2xl rounded-tl-sm border px-4 py-3.5 min-w-[220px] max-w-lg ${
                      isDark
                        ? 'bg-slate-900/95 border-slate-800/90 text-slate-200'
                        : 'bg-white border-slate-200/90 text-slate-700 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1">
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce"
                          style={{ animationDelay: '0ms' }}
                        />
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce"
                          style={{ animationDelay: '150ms' }}
                        />
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-bounce"
                          style={{ animationDelay: '300ms' }}
                        />
                      </div>
                      <span className="text-xs font-medium text-cyan-400">
                        Querying iDempiere ERP...
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-1.5 animate-pulse">
                      <div
                        className={`h-2 w-44 rounded ${
                          isDark ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      />
                      <div
                        className={`h-2 w-32 rounded ${
                          isDark ? 'bg-slate-800/70' : 'bg-slate-200/70'
                        }`}
                      />
                    </div>
                  </div>
                </motion.div>
              )}

              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Floating Jump-to-Latest Pill */}
        <AnimatePresence>
          {showScrollToBottom && messages.length > 0 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 8, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.92 }}
              transition={{ duration: 0.16 }}
              onClick={() => scrollToBottom(true)}
              className={`absolute right-6 bottom-[148px] z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium shadow-lg backdrop-blur-md cursor-pointer transition-colors ${
                isDark
                  ? 'bg-slate-900/90 border-slate-700 text-cyan-300 hover:bg-slate-800'
                  : 'bg-white/95 border-slate-200 text-indigo-600 hover:bg-slate-50'
              }`}
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Latest</span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Floating Unified Composer Dock */}
        <div
          className={`relative z-10 px-4 py-3.5 border-t backdrop-blur-md ${
            isDark
              ? 'bg-slate-900/80 border-slate-800/80'
              : 'bg-white/85 border-slate-200/80'
          }`}
        >
          <div className="w-full">
            <div
              className={`rounded-2xl border transition-all ${
                isDark
                  ? 'bg-slate-900/90 border-slate-700/80 focus-within:border-cyan-500/60 focus-within:ring-2 focus-within:ring-cyan-500/20'
                  : 'bg-white border-slate-200/90 shadow-sm focus-within:border-cyan-500/70 focus-within:ring-2 focus-within:ring-cyan-500/15'
              }`}
            >
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  autoResizeTextarea(e.target);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything about Purchase Orders, Requisitions, Vendors, or Products..."
                rows={1}
                disabled={loading}
                className={`w-full bg-transparent border-none px-4 pt-3 pb-1.5 text-[13px] leading-relaxed focus:outline-none focus:ring-0 resize-none overflow-hidden ${
                  isDark
                    ? 'text-slate-100 placeholder-slate-400'
                    : 'text-slate-900 placeholder-slate-400'
                }`}
                style={{ minHeight: '46px', maxHeight: '168px' }}
              />

              <div
                className={`px-3 pb-2.5 pt-1.5 flex items-center justify-between gap-2 border-t ${
                  isDark ? 'border-slate-800/70' : 'border-slate-100'
                }`}
              >
                <div
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium ${
                    isDark
                      ? 'bg-slate-800/80 text-cyan-400'
                      : 'bg-slate-100 text-indigo-600'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Live iDempiere Query</span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="hidden sm:inline text-[11px] text-slate-400 select-none">
                    Enter to send · Shift+Enter new line
                  </span>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => sendMessage()}
                    disabled={!input.trim() || loading}
                    title="Send message"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white text-xs font-semibold shadow-md shadow-cyan-500/20 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
                  >
                    <span>Send</span>
                    <Send className="w-3.5 h-3.5" />
                  </motion.button>
                </div>
              </div>
            </div>

            <p className="text-center text-[11px] text-slate-400 mt-2 select-none">
              AI may make mistakes. Verify critical ERP records directly in iDempiere.
            </p>
          </div>
        </div>
      </div>
    </ModuleLayout>
  );
}

function MessageBubble({
  message,
  index,
  isLatest,
  loading,
  isDark,
  userName,
  userInitials,
  copied,
  onCopy,
  onRegenerate,
}) {
  const isUser = message.role === 'user';
  const timeStr = formatMessageTime(message.timestamp);

  const markdownComponents = useMemo(
    () => ({
      p: ({ children }) => (
        <p className="text-[13px] leading-relaxed mb-2.5 last:mb-0">{children}</p>
      ),
      h1: ({ children }) => (
        <h1
          className={`text-base font-bold mt-3 mb-2 first:mt-0 ${
            isDark ? 'text-slate-50' : 'text-slate-900'
          }`}
        >
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2
          className={`text-sm font-bold mt-3 mb-1.5 first:mt-0 ${
            isDark ? 'text-slate-100' : 'text-slate-900'
          }`}
        >
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3
          className={`text-[13px] font-semibold mt-2.5 mb-1 first:mt-0 ${
            isDark ? 'text-cyan-300' : 'text-indigo-700'
          }`}
        >
          {children}
        </h3>
      ),
      ul: ({ children }) => (
        <ul className="list-disc pl-5 space-y-1 my-2 text-[13px]">{children}</ul>
      ),
      ol: ({ children }) => (
        <ol className="list-decimal pl-5 space-y-1 my-2 text-[13px]">{children}</ol>
      ),
      li: ({ children }) => <li className="leading-relaxed">{children}</li>,
      strong: ({ children }) => (
        <strong
          className={`font-semibold ${isDark ? 'text-white' : 'text-slate-950'}`}
        >
          {children}
        </strong>
      ),
      em: ({ children }) => <em className="italic opacity-90">{children}</em>,
      blockquote: ({ children }) => (
        <blockquote
          className={`border-l-2 pl-3 my-2.5 italic text-xs ${
            isDark
              ? 'border-cyan-500/60 text-slate-300 bg-slate-800/40 py-1.5 pr-2 rounded-r-lg'
              : 'border-indigo-400 text-slate-600 bg-slate-50 py-1.5 pr-2 rounded-r-lg'
          }`}
        >
          {children}
        </blockquote>
      ),
      hr: () => (
        <hr
          className={`my-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}
        />
      ),
      a: ({ href, children }) => (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className={`underline underline-offset-2 font-medium ${
            isDark
              ? 'text-cyan-400 hover:text-cyan-300'
              : 'text-indigo-600 hover:text-indigo-700'
          }`}
        >
          {children}
        </a>
      ),
      table: ({ children }) => (
        <div
          className={`my-3 rounded-2xl border overflow-x-auto shadow-sm ${
            isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200/90 bg-white'
          }`}
        >
          <table className="min-w-full text-xs border-collapse tabular-nums">{children}</table>
        </div>
      ),
      thead: ({ children }) => (
        <thead
          className={
            isDark
              ? 'bg-slate-900/95 text-slate-300 border-b border-slate-700/80'
              : 'bg-slate-50 text-slate-600 border-b border-slate-200'
          }
        >
          {children}
        </thead>
      ),
      tbody: ({ children }) => (
        <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
          {children}
        </tbody>
      ),
      th: ({ children }) => (
        <th className="px-3.5 py-2.5 text-left text-[10px] font-mono uppercase tracking-wider font-bold whitespace-nowrap">
          {children}
        </th>
      ),
      tr: ({ children }) => (
        <tr
          className={`transition-colors ${
            isDark
              ? 'even:bg-slate-900/35 hover:bg-slate-800/50'
              : 'even:bg-slate-50/50 hover:bg-blue-50/40'
          }`}
        >
          {children}
        </tr>
      ),
      td: ({ children }) => (
        <td className={`px-3.5 py-2.5 align-top whitespace-nowrap ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
          {children}
        </td>
      ),
      pre: ({ children }) => <div className="my-2">{children}</div>,
      code: ({ className, children }) => {
        const match = /language-(\w+)/.exec(className || '');
        const codeStr = String(children ?? '');
        const isBlock = Boolean(match) || codeStr.includes('\n');
        if (isBlock) {
          const lang = (match?.[1] || 'code').toLowerCase();
          const chartSpec = tryParseChartSpec(codeStr, lang);
          if (chartSpec) {
            return <AiChartBlock spec={chartSpec} isDark={isDark} />;
          }
          return (
            <CodeBlock
              language={lang}
              code={codeStr.replace(/\n$/, '')}
              isDark={isDark}
            />
          );
        }
        return (
          <code
            className={`px-1.5 py-0.5 rounded font-mono text-[11px] ${
              isDark
                ? 'bg-slate-800 text-cyan-300 border border-slate-700/70'
                : 'bg-slate-100 text-indigo-700 border border-slate-200/80'
            }`}
          >
            {children}
          </code>
        );
      },
    }),
    [isDark]
  );

  if (isUser) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="group flex items-start justify-end gap-2.5"
      >
        <div className="flex items-center gap-1.5 max-w-[85%] sm:max-w-[75%]">
          <button
            type="button"
            onClick={onCopy}
            title={copied ? 'Copied!' : 'Copy message'}
            className={`opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-lg border transition-all cursor-pointer flex-shrink-0 ${
              copied
                ? 'opacity-100 bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : isDark
                ? 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 shadow-sm'
            }`}
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          </button>

          <div className="px-4 py-3 rounded-2xl rounded-tr-sm bg-gradient-to-br from-indigo-600 via-indigo-500 to-cyan-600 text-white shadow-md shadow-indigo-950/25">
            <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
              {message.content}
            </p>
            {timeStr && (
              <div className="flex justify-end mt-1 font-mono text-[10px] text-cyan-100/80 select-none">
                {timeStr}
              </div>
            )}
          </div>
        </div>

        <div
          title={userName || 'You'}
          className={`flex-shrink-0 w-8 h-8 rounded-xl border flex items-center justify-center text-[11px] font-bold shadow-sm select-none ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-slate-200'
              : 'bg-white border-slate-200 text-slate-700'
          }`}
        >
          {userInitials || <User className="w-4 h-4" />}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="group flex items-start gap-2.5"
    >
      <div
        className={`flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center shadow-md ${
          message.isError
            ? 'bg-rose-500/15 border border-rose-500/30 text-rose-400 shadow-rose-950/10'
            : 'bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 text-white shadow-cyan-500/20'
        }`}
      >
        {message.isError ? (
          <AlertCircle className="w-4 h-4" />
        ) : (
          <Bot className="w-4 h-4" />
        )}
      </div>

      <div className="flex flex-col items-start min-w-0 max-w-[88%] sm:max-w-[85%]">
        <div
          className={`w-full rounded-2xl rounded-tl-sm border px-4 py-3 ${
            message.isError
              ? isDark
                ? 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-700'
              : isDark
              ? 'bg-slate-900/95 border-slate-800/90 text-slate-100 shadow-sm'
              : 'bg-white border-slate-200/90 text-slate-800 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <span
              className={`text-[11px] font-semibold ${
                message.isError
                  ? 'text-rose-400'
                  : isDark
                  ? 'text-cyan-400'
                  : 'text-indigo-600'
              }`}
            >
              {message.isError ? 'AdyaGo AI · Error' : 'AdyaGo AI'}
            </span>
            {timeStr && (
              <span className="font-mono text-[10px] text-slate-400 select-none">
                {timeStr}
              </span>
            )}
          </div>

          {message.isError ? (
            <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
              {message.content}
            </p>
          ) : (
            <div className="min-w-0 break-words">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                {message.content}
              </ReactMarkdown>
            </div>
          )}
        </div>

        {/* Action Row */}
        <div
          className={`flex items-center gap-2 mt-1.5 px-1 transition-opacity ${
            isLatest ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          {!message.isError && (
            <button
              type="button"
              onClick={onCopy}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                copied
                  ? 'text-emerald-400 bg-emerald-500/10'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          )}

          {isLatest && !loading && (
            <button
              type="button"
              onClick={onRegenerate}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                message.isError
                  ? isDark
                    ? 'text-rose-300 bg-rose-500/15 hover:bg-rose-500/25'
                    : 'text-rose-700 bg-rose-100 hover:bg-rose-200'
                  : isDark
                  ? 'text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80'
                  : 'text-slate-500 hover:text-indigo-600 hover:bg-slate-200/60'
              }`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>{message.isError ? 'Retry' : 'Regenerate'}</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
