import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageSquare,
  Send,
  ImagePlus,
  X,
  RefreshCw,
  Loader2,
  CheckCheck,
  ExternalLink,
  Search,
  UploadCloud,
  Copy,
  Check,
  Maximize2,
  ChevronDown,
  Download,
  Sparkles,
} from 'lucide-react';
import { receiptApi } from '../../../../api/receipt';

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-cyan-500',
  'from-cyan-500 to-teal-500',
  'from-violet-500 to-indigo-500',
  'from-emerald-500 to-cyan-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
];

const QUICK_STARTERS = [
  'Items inspected and received in good condition',
  'Delivery note / packing list verified against PO',
  'Quantity discrepancy noted — please review photo',
];

const getInitials = (name) => {
  if (!name) return '?';
  const cleaned = String(name).replace(/[^a-zA-Z0-9\s._-]/g, '').trim();
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase() || '?';
};

const getAvatarGradient = (seed) => {
  const str = String(seed || '0');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
};

const getDateKey = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDateSeparator = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);

  const now = new Date();
  const todayKey = getDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getDateKey(yesterday);
  const targetKey = getDateKey(d);

  if (targetKey === todayKey) return 'Today';
  if (targetKey === yesterdayKey) return 'Yesterday';

  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatShortTime = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return dateStr;
  }
};

const formatFileSize = (bytes) => {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

const getEntryId = (entry) => entry?.cm_chatentry_id ?? entry?.id;
const getSenderId = (entry) => entry?.createdby ?? entry?.ad_user_id;
const getSenderName = (entry) => {
  const sid = getSenderId(entry);
  return (
    entry?.user_description ||
    entry?.user_name ||
    (sid ? `User #${sid}` : 'System User')
  );
};

export default function ReceiptChatTab({
  receiptId,
  displayDocNo,
  isReadOnly,
  session,
  isDark,
  onTokenExpired,
  onChatCountChange,
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputText, setInputText] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState(null);
  const [modalPreviewImage, setModalPreviewImage] = useState(null);
  const [errorBanner, setErrorBanner] = useState(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  const messagesContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const searchInputRef = useRef(null);
  const dragCounterRef = useRef(0);

  const currentClientId =
    session?.clientId || session?.client_id || session?.client?.id || 0;
  const currentUserId = session?.user?.id || session?.user?.userId || 0;

  const scrollToBottom = (smooth = false) => {
    const el = messagesContainerRef.current;
    if (!el) return;
    if (smooth && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
    setShowScrollToBottom(false);
  };

  const handleContainerScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollToBottom(distFromBottom > 140);
  };

  const loadChat = async () => {
    if (!receiptId) return;
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await receiptApi.getChat(receiptId);
      if (res && res.data) {
        setMessages(res.data);
        if (typeof onChatCountChange === 'function') {
          onChatCountChange(res.data.length);
        }
      } else {
        setMessages([]);
        if (typeof onChatCountChange === 'function') {
          onChatCountChange(0);
        }
      }
    } catch (err) {
      console.error('Failed to load receipt chat:', err);
      setErrorBanner('Failed to load discussion messages.');
    } finally {
      setLoading(false);
      setTimeout(() => scrollToBottom(false), 100);
    }
  };

  useEffect(() => {
    loadChat();
  }, [receiptId]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      scrollToBottom(false);
    }
  }, [messages]);

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  useEffect(() => {
    if (!modalPreviewImage) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setModalPreviewImage(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalPreviewImage]);

  const participants = useMemo(() => {
    const map = new Map();
    messages.forEach((entry) => {
      const name = getSenderName(entry);
      const sid = getSenderId(entry);
      const key = sid ? String(sid) : name;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name,
          initials: getInitials(name),
          gradient: getAvatarGradient(key),
        });
      }
    });
    return Array.from(map.values());
  }, [messages]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((entry) => {
      const sender = getSenderName(entry).toLowerCase();
      const body = (entry.characterdata || '').toLowerCase();
      return sender.includes(q) || body.includes(q);
    });
  }, [messages, searchQuery]);

  const validateAndSelectImage = (file) => {
    if (!file) return;

    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
    const fileExt = '.' + (file.name.split('.').pop() || '').toLowerCase();
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];

    if (
      !allowedExtensions.includes(fileExt) ||
      !file.type ||
      !allowedMimes.includes(file.type.toLowerCase()) ||
      fileExt === '.svg' ||
      file.type.includes('svg')
    ) {
      setErrorBanner(
        'Security validation failed: Only JPG, PNG, and WEBP image files are allowed in chat (SVG, scripts, and other file types are prohibited).'
      );
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setErrorBanner('Image file size exceeds the 2 MB limit.');
      return;
    }

    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setSelectedImage(file);
    const url = URL.createObjectURL(file);
    setImagePreviewUrl(url);
    setErrorBanner(null);
  };

  const clearSelectedImage = () => {
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setSelectedImage(null);
    setImagePreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePaste = (e) => {
    const clipboardData = e.clipboardData || window.clipboardData;
    if (!clipboardData || !clipboardData.items) return;

    for (const item of clipboardData.items) {
      if (item.type.indexOf('image') !== -1) {
        e.preventDefault();
        const blob = item.getAsFile();
        if (blob) {
          const filename = `pasted_image_${Date.now()}.png`;
          const file = new File([blob], filename, { type: blob.type });
          validateAndSelectImage(file);
        }
        break;
      }
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (
      e.dataTransfer?.types &&
      Array.from(e.dataTransfer.types).includes('Files')
    ) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      validateAndSelectImage(file);
    }
  };

  const autoResizeTextarea = (el) => {
    if (!el) return;
    el.style.height = '44px';
    const newHeight = Math.max(44, Math.min(el.scrollHeight, 160));
    el.style.height = `${newHeight}px`;
    el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden';
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleQuickStarter = (text) => {
    setInputText(text);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        autoResizeTextarea(textareaRef.current);
      }
    }, 20);
  };

  const handleCopyMessage = async (entryId, text) => {
    if (!text || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(entryId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === entryId ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    const text = inputText.trim();

    if (!text && !selectedImage) return;
    if (sending) return;

    setSending(true);
    setErrorBanner(null);

    try {
      await receiptApi.sendChatMessage(receiptId, {
        message: text,
        file: selectedImage,
        clientId: currentClientId,
        userId: currentUserId,
      });
      setInputText('');
      clearSelectedImage();

      if (textareaRef.current) {
        textareaRef.current.style.height = '44px';
        textareaRef.current.style.overflowY = 'hidden';
      }

      await loadChat();
    } catch (err) {
      console.error('Failed to send receipt message:', err);
      const errMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Failed to send message.';
      if (
        err.response?.status === 401 ||
        errMsg.includes('401') ||
        errMsg.includes('Token has expired') ||
        errMsg.includes('token')
      ) {
        if (onTokenExpired) onTokenExpired();
      } else {
        setErrorBanner(errMsg);
      }
    } finally {
      setSending(false);
    }
  };

  const dotPatternStyle = {
    backgroundImage: isDark
      ? 'radial-gradient(rgba(148, 163, 184, 0.1) 1px, transparent 1px)'
      : 'radial-gradient(rgba(100, 116, 139, 0.14) 1px, transparent 1px)',
    backgroundSize: '20px 20px',
  };

  return (
    <div className="p-4 sm:p-6">
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative flex flex-col h-[660px] rounded-2xl border overflow-hidden transition-colors ${
          isDark
            ? 'bg-slate-950/90 border-slate-800/90 shadow-2xl shadow-black/40'
            : 'bg-slate-50/90 border-slate-200/90 shadow-lg shadow-slate-200/60'
        }`}
      >
        {/* Frosted Glass Header */}
        <div
          className={`px-4 sm:px-6 py-3.5 border-b backdrop-blur-md flex items-center justify-between gap-3 z-10 ${
            isDark
              ? 'bg-slate-900/80 border-slate-800/80'
              : 'bg-white/85 border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/20 flex-shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4
                  className={`font-semibold text-sm tracking-tight ${
                    isDark ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  Document Discussion
                </h4>
                {displayDocNo && (
                  <span
                    className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold border ${
                      isDark
                        ? 'bg-slate-800/90 border-slate-700 text-cyan-400'
                        : 'bg-cyan-50 border-cyan-200 text-cyan-700'
                    }`}
                  >
                    {displayDocNo}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>
                    {messages.length} {messages.length === 1 ? 'message' : 'messages'}
                  </span>
                </span>
                <span className="opacity-50">·</span>
                <span>
                  {participants.length}{' '}
                  {participants.length === 1 ? 'participant' : 'participants'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Overlapping Participant Avatar Stack */}
            {participants.length > 0 && (
              <div className="hidden md:flex items-center -space-x-2 mr-1">
                {participants.slice(0, 4).map((p) => (
                  <div
                    key={p.key}
                    title={p.name}
                    className={`w-7 h-7 rounded-full bg-gradient-to-br ${p.gradient} text-white text-[10px] font-bold flex items-center justify-center ring-2 ${
                      isDark ? 'ring-slate-900' : 'ring-white'
                    } shadow-sm cursor-default select-none`}
                  >
                    {p.initials}
                  </div>
                ))}
                {participants.length > 4 && (
                  <div
                    title={participants
                      .slice(4)
                      .map((p) => p.name)
                      .join(', ')}
                    className={`w-7 h-7 rounded-full text-[10px] font-mono font-bold flex items-center justify-center ring-2 ${
                      isDark
                        ? 'bg-slate-800 text-slate-300 ring-slate-900'
                        : 'bg-slate-200 text-slate-700 ring-white'
                    } select-none`}
                  >
                    +{participants.length - 4}
                  </div>
                )}
              </div>
            )}

            {/* Collapsible Inline Search */}
            <AnimatePresence initial={false}>
              {searchOpen && (
                <motion.div
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 190, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="overflow-hidden"
                >
                  <div
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs ${
                      isDark
                        ? 'bg-slate-800/90 border-slate-700 text-slate-100'
                        : 'bg-slate-100 border-slate-200 text-slate-900'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setSearchQuery('');
                          setSearchOpen(false);
                        }
                      }}
                      placeholder="Filter messages..."
                      className="w-full bg-transparent outline-none text-xs placeholder-slate-400"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        title="Clear filter"
                        className="text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => {
                if (searchOpen) {
                  setSearchQuery('');
                  setSearchOpen(false);
                } else {
                  setSearchOpen(true);
                }
              }}
              title="Search messages"
              className={`h-8 w-8 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                searchOpen
                  ? isDark
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-400'
                    : 'bg-cyan-50 border-cyan-300 text-cyan-600'
                  : isDark
                  ? 'bg-slate-800/70 border-slate-700/80 text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={loadChat}
              disabled={loading}
              title="Refresh discussion"
              className={`h-8 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'bg-slate-800/70 border-slate-700/80 text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-400' : ''}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Error Banner */}
        <AnimatePresence>
          {errorBanner && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden z-10"
            >
              <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/20 text-rose-400 text-xs flex items-center justify-between gap-3">
                <span>{errorBanner}</span>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  className="text-rose-400 hover:text-rose-300 cursor-pointer flex-shrink-0"
                  title="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Message Canvas */}
        <div
          ref={messagesContainerRef}
          onScroll={handleContainerScroll}
          style={dotPatternStyle}
          className="flex-1 px-4 sm:px-6 py-5 overflow-y-auto relative"
        >
          {loading && messages.length === 0 ? (
            /* Animated Pulse Skeletons */
            <div className="space-y-4 py-2">
              <div className="flex items-end gap-2.5 max-w-[68%] animate-pulse">
                <div
                  className={`w-8 h-8 rounded-full flex-shrink-0 ${
                    isDark ? 'bg-slate-800' : 'bg-slate-200'
                  }`}
                />
                <div className="space-y-1.5 flex-1">
                  <div
                    className={`h-3 w-24 rounded ${
                      isDark ? 'bg-slate-800' : 'bg-slate-200'
                    }`}
                  />
                  <div
                    className={`h-16 rounded-2xl ${
                      isDark ? 'bg-slate-800/80' : 'bg-slate-200/80'
                    }`}
                  />
                </div>
              </div>
              <div className="flex justify-end animate-pulse">
                <div
                  className={`h-12 w-56 rounded-2xl ${
                    isDark ? 'bg-indigo-500/20' : 'bg-indigo-100'
                  }`}
                />
              </div>
              <div className="flex items-end gap-2.5 max-w-[60%] animate-pulse">
                <div
                  className={`w-8 h-8 rounded-full flex-shrink-0 ${
                    isDark ? 'bg-slate-800' : 'bg-slate-200'
                  }`}
                />
                <div
                  className={`h-14 flex-1 rounded-2xl ${
                    isDark ? 'bg-slate-800/80' : 'bg-slate-200/80'
                  }`}
                />
              </div>
            </div>
          ) : filteredMessages.length === 0 ? (
            /* Modern Empty / Search-Empty State */
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
              <div className="relative mb-4">
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 blur-xl opacity-20" />
                <div
                  className={`relative w-14 h-14 rounded-2xl border flex items-center justify-center ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-cyan-400'
                      : 'bg-white border-slate-200 text-indigo-500 shadow-sm'
                  }`}
                >
                  {searchQuery.trim() ? (
                    <Search className="w-6 h-6" />
                  ) : (
                    <Sparkles className="w-6 h-6" />
                  )}
                </div>
              </div>

              {searchQuery.trim() ? (
                <>
                  <p
                    className={`font-semibold text-sm ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    No matching messages
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs">
                    Nothing matched &ldquo;{searchQuery.trim()}&rdquo; in this discussion.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`mt-4 px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Clear search
                  </button>
                </>
              ) : (
                <>
                  <p
                    className={`font-semibold text-sm ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    Start the discussion
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm leading-relaxed">
                    Collaborate on this material receipt with warehouse notes, quality inspection updates, or pasted photos.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 mt-5 max-w-md">
                    {QUICK_STARTERS.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => handleQuickStarter(starter)}
                        className={`px-3 py-1.5 rounded-full border text-[11px] font-medium transition-all cursor-pointer ${
                          isDark
                            ? 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 hover:bg-slate-800'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-cyan-500/60 hover:text-cyan-700 shadow-sm'
                        }`}
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div>
              {filteredMessages.map((entry, idx) => {
                const prev = idx > 0 ? filteredMessages[idx - 1] : null;
                const next =
                  idx < filteredMessages.length - 1
                    ? filteredMessages[idx + 1]
                    : null;

                const entryId = getEntryId(entry) ?? idx;
                const senderId = getSenderId(entry);
                const prevSenderId = prev ? getSenderId(prev) : null;
                const nextSenderId = next ? getSenderId(next) : null;

                const currDateKey = getDateKey(entry.created);
                const prevDateKey = prev ? getDateKey(prev.created) : '';
                const nextDateKey = next ? getDateKey(next.created) : '';

                const showDateDivider =
                  Boolean(currDateKey) && currDateKey !== prevDateKey;

                const isWithinFiveMin = (a, b) => {
                  if (!a?.created || !b?.created) return false;
                  const diff = Math.abs(
                    new Date(a.created).getTime() - new Date(b.created).getTime()
                  );
                  return !isNaN(diff) && diff <= 5 * 60 * 1000;
                };

                const isGroupedWithPrev =
                  !showDateDivider &&
                  prev &&
                  senderId != null &&
                  prevSenderId != null &&
                  Number(prevSenderId) === Number(senderId) &&
                  isWithinFiveMin(prev, entry);

                const isGroupedWithNext =
                  next &&
                  currDateKey === nextDateKey &&
                  senderId != null &&
                  nextSenderId != null &&
                  Number(nextSenderId) === Number(senderId) &&
                  isWithinFiveMin(entry, next);

                const isSelf =
                  Boolean(
                    currentUserId &&
                      senderId != null &&
                      Number(senderId) === Number(currentUserId)
                  );
                const senderName = getSenderName(entry);
                const timeStr = formatShortTime(entry.created);
                const senderSeed = senderId || senderName;

                const renderedAttachments = (entry.attachments || []).map(
                  (att, attIdx) => ({
                    key: `${attIdx}-${att.name}`,
                    url: receiptApi.getChatAttachmentUrl(entryId, att.name),
                    name: att.name,
                  })
                );
                if (renderedAttachments.length === 0 && entry.image_data) {
                  renderedAttachments.push({
                    key: 'legacy-image',
                    url: `data:image/jpeg;base64,${entry.image_data}`,
                    name: 'Attachment.jpg',
                  });
                }

                let bubbleRadius = '';
                if (isSelf) {
                  if (!isGroupedWithPrev && !isGroupedWithNext) {
                    bubbleRadius = 'rounded-2xl rounded-tr-sm';
                  } else if (!isGroupedWithPrev && isGroupedWithNext) {
                    bubbleRadius = 'rounded-2xl rounded-br-md';
                  } else if (isGroupedWithPrev && isGroupedWithNext) {
                    bubbleRadius = 'rounded-2xl rounded-r-md';
                  } else {
                    bubbleRadius = 'rounded-2xl rounded-tr-md rounded-br-sm';
                  }
                } else {
                  if (!isGroupedWithPrev && !isGroupedWithNext) {
                    bubbleRadius = 'rounded-2xl rounded-tl-sm';
                  } else if (!isGroupedWithPrev && isGroupedWithNext) {
                    bubbleRadius = 'rounded-2xl rounded-bl-md';
                  } else if (isGroupedWithPrev && isGroupedWithNext) {
                    bubbleRadius = 'rounded-2xl rounded-l-md';
                  } else {
                    bubbleRadius = 'rounded-2xl rounded-tl-md rounded-bl-sm';
                  }
                }

                return (
                  <React.Fragment key={entryId}>
                    {/* Floating Date Separator Pill */}
                    {showDateDivider && (
                      <div className="flex items-center gap-3 my-4 first:mt-0 select-none">
                        <div
                          className={`flex-1 h-px ${
                            isDark ? 'bg-slate-800/80' : 'bg-slate-200/90'
                          }`}
                        />
                        <span
                          className={`px-3 py-1 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider border backdrop-blur-sm ${
                            isDark
                              ? 'bg-slate-900/90 border-slate-800 text-slate-400'
                              : 'bg-white/90 border-slate-200 text-slate-500 shadow-sm'
                          }`}
                        >
                          {formatDateSeparator(entry.created)}
                        </span>
                        <div
                          className={`flex-1 h-px ${
                            isDark ? 'bg-slate-800/80' : 'bg-slate-200/90'
                          }`}
                        />
                      </div>
                    )}

                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className={`group flex flex-col ${
                        isSelf ? 'items-end' : 'items-start'
                      } ${isGroupedWithPrev ? 'mt-1' : 'mt-3.5 first:mt-0'}`}
                    >
                      <div
                        className={`flex items-end gap-2.5 max-w-[88%] sm:max-w-[74%] ${
                          isSelf ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        {/* Sender Avatar or Alignment Spacer for Incoming Messages */}
                        {!isSelf && (
                          <div className="w-8 flex-shrink-0 flex justify-center">
                            {!isGroupedWithPrev ? (
                              <div
                                title={senderName}
                                className={`w-8 h-8 rounded-full bg-gradient-to-br ${getAvatarGradient(
                                  senderSeed
                                )} text-white text-[11px] font-bold flex items-center justify-center shadow-sm select-none`}
                              >
                                {getInitials(senderName)}
                              </div>
                            ) : (
                              <div className="w-8" />
                            )}
                          </div>
                        )}

                        <div
                          className={`flex flex-col ${
                            isSelf ? 'items-end' : 'items-start'
                          } min-w-0`}
                        >
                          {/* Sender Name Header (first message of group) */}
                          {!isGroupedWithPrev && (
                            <span
                              className={`text-[11px] font-semibold mb-1 px-1 ${
                                isSelf
                                  ? isDark
                                    ? 'text-cyan-400'
                                    : 'text-indigo-600'
                                  : isDark
                                  ? 'text-slate-300'
                                  : 'text-slate-600'
                              }`}
                            >
                              {isSelf ? `You (${senderName})` : senderName}
                            </span>
                          )}

                          <div
                            className={`flex items-center gap-1.5 ${
                              isSelf ? 'flex-row-reverse' : 'flex-row'
                            }`}
                          >
                            {/* Message Bubble */}
                            <div
                              className={`${bubbleRadius} overflow-hidden transition-all ${
                                isSelf
                                  ? 'bg-gradient-to-br from-indigo-600 via-indigo-500 to-cyan-600 text-white shadow-md shadow-indigo-950/25'
                                  : isDark
                                  ? 'bg-slate-900/95 border border-slate-800 text-slate-100 shadow-sm'
                                  : 'bg-white border border-slate-200/90 text-slate-800 shadow-sm'
                              }`}
                            >
                              {/* Image Attachments Grid */}
                              {renderedAttachments.length > 0 && (
                                <div
                                  className={`p-1.5 grid gap-1.5 ${
                                    renderedAttachments.length === 1
                                      ? 'grid-cols-1'
                                      : 'grid-cols-2'
                                  }`}
                                >
                                  {renderedAttachments.map((att) => (
                                    <div
                                      key={att.key}
                                      onClick={() =>
                                        setModalPreviewImage({
                                          url: att.url,
                                          name: att.name,
                                        })
                                      }
                                      className="group/img relative overflow-hidden rounded-xl bg-black/10 cursor-pointer"
                                    >
                                      <img
                                        src={att.url}
                                        alt={att.name}
                                        className="w-full max-h-72 object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
                                        loading="lazy"
                                      />
                                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent opacity-0 group-hover/img:opacity-100 transition-opacity flex items-end justify-between p-2">
                                        <span className="text-[10px] font-medium text-white truncate max-w-[80%]">
                                          {att.name}
                                        </span>
                                        <span className="p-1 rounded-md bg-black/40 text-white backdrop-blur-sm">
                                          <Maximize2 className="w-3 h-3" />
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Message Body & Timestamp */}
                              <div className="px-3.5 py-2.5">
                                {entry.characterdata && (
                                  <p className="text-[13px] leading-relaxed whitespace-pre-line break-words">
                                    {entry.characterdata}
                                  </p>
                                )}

                                <div
                                  className={`flex items-center justify-end gap-1 mt-1 select-none font-mono text-[10px] ${
                                    isSelf
                                      ? 'text-cyan-100/80'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  <span>{timeStr}</span>
                                  {isSelf && (
                                    <CheckCheck className="w-3.5 h-3.5 text-cyan-200 inline-block" />
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Hover Copy Action */}
                            {entry.characterdata && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyMessage(entryId, entry.characterdata)
                                }
                                title={
                                  copiedId === entryId
                                    ? 'Copied!'
                                    : 'Copy message'
                                }
                                className={`opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-lg border transition-all cursor-pointer flex-shrink-0 ${
                                  copiedId === entryId
                                    ? 'opacity-100 bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                                    : isDark
                                    ? 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                                    : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 shadow-sm'
                                }`}
                              >
                                {copiedId === entryId ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>

        {/* Floating Jump-to-Latest Button */}
        <AnimatePresence>
          {showScrollToBottom && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 8, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.92 }}
              transition={{ duration: 0.16 }}
              onClick={() => scrollToBottom(true)}
              className={`absolute right-6 bottom-[126px] z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium shadow-lg backdrop-blur-md cursor-pointer transition-colors ${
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
          className={`px-4 py-3 border-t backdrop-blur-md z-10 ${
            isDark
              ? 'bg-slate-900/80 border-slate-800/80'
              : 'bg-white/85 border-slate-200/80'
          }`}
        >
          <form onSubmit={handleSendMessage}>
            <input
              type="file"
              ref={fileInputRef}
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  validateAndSelectImage(e.target.files[0]);
                }
              }}
              className="hidden"
            />

            <div
              className={`rounded-2xl border transition-all ${
                isDark
                  ? 'bg-slate-900/90 border-slate-700/80 focus-within:border-cyan-500/60 focus-within:ring-2 focus-within:ring-cyan-500/20'
                  : 'bg-white border-slate-200/90 shadow-sm focus-within:border-cyan-500/70 focus-within:ring-2 focus-within:ring-cyan-500/15'
              }`}
            >
              {/* Animated Staged Image Preview Strip */}
              <AnimatePresence>
                {selectedImage && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div
                      className={`px-3 pt-3 pb-2 border-b flex items-center justify-between gap-3 ${
                        isDark ? 'border-slate-800' : 'border-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={imagePreviewUrl}
                          alt="Attachment preview"
                          className="w-11 h-11 object-cover rounded-xl border border-slate-300 dark:border-slate-700 flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-medium truncate max-w-[220px] sm:max-w-xs ${
                              isDark ? 'text-slate-200' : 'text-slate-800'
                            }`}
                          >
                            {selectedImage.name}
                          </p>
                          <span
                            className={`inline-block mt-0.5 px-1.5 py-0.5 rounded font-mono text-[10px] ${
                              isDark
                                ? 'bg-slate-800 text-cyan-400'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {formatFileSize(selectedImage.size)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={clearSelectedImage}
                        title="Remove image"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer flex-shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Auto-Expanding Textarea */}
              <textarea
                ref={textareaRef}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  autoResizeTextarea(e.target);
                }}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                rows={1}
                placeholder="Write a message, or drag & paste an image..."
                disabled={sending}
                className={`w-full bg-transparent border-none px-4 pt-3 pb-1.5 text-[13px] leading-relaxed focus:outline-none focus:ring-0 resize-none overflow-hidden ${
                  isDark
                    ? 'text-slate-100 placeholder-slate-400'
                    : 'text-slate-900 placeholder-slate-400'
                }`}
                style={{ minHeight: '44px', maxHeight: '160px' }}
              />

              {/* Bottom Composer Toolbar */}
              <div
                className={`px-3 pb-2.5 pt-1.5 flex items-center justify-between gap-2 border-t ${
                  isDark ? 'border-slate-800/70' : 'border-slate-100'
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach Image (JPG, PNG, WEBP · Max 2 MB)"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-300 hover:text-cyan-300 hover:bg-slate-800'
                        : 'text-slate-600 hover:text-indigo-600 hover:bg-slate-100'
                    }`}
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span className="hidden sm:inline">Attach</span>
                  </button>
                  <span className="hidden md:inline text-[11px] text-slate-400 select-none">
                    or paste image
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="hidden sm:inline text-[11px] text-slate-400 select-none">
                    Enter to send · Shift+Enter new line
                  </span>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    disabled={sending || (!inputText.trim() && !selectedImage)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white text-xs font-semibold shadow-md shadow-cyan-500/20 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
                    title="Send Message"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending</span>
                      </>
                    ) : (
                      <>
                        <span>Send</span>
                        <Send className="w-3.5 h-3.5" />
                      </>
                    )}
                  </motion.button>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Full-Container Drag-and-Drop Overlay */}
        <AnimatePresence>
          {isDragging && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className={`absolute inset-0 z-30 flex items-center justify-center p-6 backdrop-blur-sm ${
                isDark ? 'bg-slate-950/80' : 'bg-white/85'
              }`}
            >
              <div className="w-full h-full rounded-2xl border-2 border-dashed border-cyan-400 flex flex-col items-center justify-center text-center gap-2">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-1">
                  <UploadCloud className="w-7 h-7" />
                </div>
                <p
                  className={`text-sm font-semibold ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  Drop image to attach
                </p>
                <p className="text-xs text-slate-400 font-mono">
                  JPG, PNG, WEBP · Max 2 MB
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Portal Image Preview Lightbox Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {modalPreviewImage && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setModalPreviewImage(null)}
                className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 10 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  onClick={(e) => e.stopPropagation()}
                  role="dialog"
                  aria-modal="true"
                  className={`w-full max-w-4xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
                    isDark
                      ? 'bg-slate-900 border-slate-700/80'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between px-5 py-3 border-b backdrop-blur-md ${
                      isDark
                        ? 'bg-slate-950/70 border-slate-800'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <h4
                      className={`text-xs font-mono font-semibold truncate max-w-[65%] ${
                        isDark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      {modalPreviewImage.name}
                    </h4>
                    <div className="flex items-center gap-2">
                      <a
                        href={modalPreviewImage.url}
                        download={modalPreviewImage.name}
                        title="Download image"
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-cyan-300 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Download className="w-4 h-4" />
                      </a>
                      <a
                        href={modalPreviewImage.url}
                        target="_blank"
                        rel="noreferrer"
                        title="Open in new tab"
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-cyan-300 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setModalPreviewImage(null)}
                        title="Close"
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-black/25">
                    <img
                      src={modalPreviewImage.url}
                      alt={modalPreviewImage.name}
                      className="max-h-[75vh] max-w-full object-contain rounded-xl shadow-lg"
                    />
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
