import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import type { Conversation, Doc, Message } from "../lib/types";
import type { Translations } from "../i18n";

export default function Chat() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { locale, setLocale, t } = useLanguage();
  // Hội thoại đang mở lấy từ URL: "/" = chat mới, "/c/<id>" = mở hội thoại đó
  const { id: routeId } = useParams();
  const navigate = useNavigate();
  const activeId = routeId ?? null;
  const openConversation = (id: string) => navigate(`/c/${id}`);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [progress, setProgress] = useState("");
  const [attachedDocs, setAttachedDocs] = useState<Doc[]>([]);
  const [uploading, setUploading] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Hiệu ứng gõ chữ cho câu trả lời vừa nhận
  const [streamId, setStreamId] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [search, setSearch] = useState("");
  const [userMenu, setUserMenu] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const skipLoadRef = useRef<string | null>(null);

  // Ánh xạ progress key từ backend sang chuỗi hiển thị theo ngôn ngữ
  const translateProgress = (stage: string): string => {
    const key = `progress_${stage}` as keyof Translations;
    return (t as any)[key] || stage;
  };

  // ----- Danh sách hội thoại (KHÔNG tự mở hội thoại cũ — vào trang là màn hình chat mới) -----
  useEffect(() => {
    api.get<Conversation[]>("/conversations").then((r) => setConversations(r.data));
  }, []);

  // ----- Socket.IO -----
  useEffect(() => {
    const socket = getSocket();
    const onNew = (msg: Message) => {
      if (msg.conversationId !== activeId) return;
      setMessages((prev) => [...prev, msg]);
      if (msg.role === "assistant") {
        setTyping(false);
        setProgress("");
        // chỉ tin nhắn vừa tới mới chạy hiệu ứng gõ (lịch sử tải lại thì hiện luôn)
        setStreamId(msg._id);
        setShown(0);
      }
    };
    const onTyping = () => setTyping(true);
    const onProgress = ({ conversationId, stage }: { conversationId: string; stage: string }) => {
      if (conversationId === activeId) setProgress(stage);
    };
    const onConvUpdated = ({ _id, title }: { _id: string; title: string }) => {
      setConversations((prev) => prev.map((c) => (c._id === _id ? { ...c, title } : c)));
    };
    socket.on("new_message", onNew);
    socket.on("bot_typing", onTyping);
    socket.on("bot_progress", onProgress);
    socket.on("conversation_updated", onConvUpdated);
    return () => {
      socket.off("new_message", onNew);
      socket.off("bot_typing", onTyping);
      socket.off("bot_progress", onProgress);
      socket.off("conversation_updated", onConvUpdated);
    };
  }, [activeId]);

  // ----- Đổi hội thoại -> load messages + join room -----
  useEffect(() => {
    setStreamId(null); // đổi hội thoại -> dừng hiệu ứng gõ đang chạy
    setProgress("");
    if (!activeId) {
      setMessages([]);
      setTyping(false);
      return;
    }
    getSocket().emit("join_conversation", activeId);
    setTyping(false);
    // Hội thoại vừa được tạo từ tin nhắn đầu tiên: chắc chắn rỗng, bỏ qua fetch để
    // không ghi đè mất tin nhắn vừa gửi (tránh đua giữa GET và sự kiện socket).
    if (skipLoadRef.current === activeId) {
      skipLoadRef.current = null;
      return;
    }
    api
      .get<Message[]>(`/conversations/${activeId}/messages`)
      .then((r) => setMessages(r.data))
      .catch(() => navigate("/", { replace: true })); // mã hội thoại sai / không thuộc user
  }, [activeId]);

  // ----- Tài liệu đính kèm riêng của hội thoại hiện tại -----
  const loadAttachedDocs = (conversationId: string) => {
    api.get<Doc[]>("/documents", { params: { conversationId } }).then((r) => setAttachedDocs(r.data));
  };

  useEffect(() => {
    if (!activeId) return setAttachedDocs([]);
    loadAttachedDocs(activeId);
  }, [activeId]);

  // Còn tài liệu đang xử lý -> poll để cập nhật trạng thái khi backend xong
  useEffect(() => {
    if (!activeId || !attachedDocs.some((d) => d.status === "processing" || d.status === "uploaded")) return;
    const timer = setInterval(() => loadAttachedDocs(activeId), 3000);
    return () => clearInterval(timer);
  }, [activeId, attachedDocs]);

  const attachFile = async (file: File) => {
    setUploading(true);
    try {
      const convId = await ensureConversation();
      const form = new FormData();
      form.append("file", file);
      form.append("conversationId", convId);
      await api.post("/documents", form);
      loadAttachedDocs(convId);
    } catch (err: any) {
      alert(err.response?.data?.message || t.attachFailed);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // Hiện dần từng đoạn ký tự — cả câu trả lời mất ~6s bất kể dài ngắn
  useEffect(() => {
    if (!streamId) return;
    const msg = messages.find((m) => m._id === streamId);
    if (!msg) return setStreamId(null);
    const total = msg.content.length;
    if (shown >= total) return setStreamId(null);
    const step = Math.max(2, Math.ceil(total / 400));
    const timer = setTimeout(() => setShown((s) => Math.min(total, s + step)), 16);
    return () => clearTimeout(timer);
  }, [streamId, shown, messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing, shown]);

  // Ô nhập tự giãn theo nội dung
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
  }, [input]);

  // Về màn hình chat mới — hội thoại chỉ được tạo khi gửi tin nhắn đầu tiên
  // (không tạo sẵn bản ghi rỗng như trước).
  const newChat = () => {
    setMessages([]);
    setInput("");
    setTyping(false);
    navigate("/");
  };

  const ensureConversation = async (): Promise<string> => {
    if (activeId) return activeId;
    const res = await api.post<Conversation>("/conversations");
    skipLoadRef.current = res.data._id;
    setConversations((prev) => [res.data, ...prev]);
    setMessages([]);
    getSocket().emit("join_conversation", res.data._id);
    // replace: nút Back sẽ về trang trước chứ không kẹt ở màn hình chat mới
    navigate(`/c/${res.data._id}`, { replace: true });
    return res.data._id;
  };

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content) return;
    setInput("");
    const convId = await ensureConversation();
    getSocket().emit("send_message", { conversationId: convId, content });
  };

  const removeConversation = async (id: string) => {
    await api.delete(`/conversations/${id}`);
    setConversations((prev) => prev.filter((c) => c._id !== id));
    if (activeId === id) {
      setMessages([]);
      navigate("/");
    }
  };

  // Sắp xếp: ghim lên đầu, giữ nguyên thứ tự tương đối còn lại
  const sortConvs = (list: Conversation[]) =>
    [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned));

  const togglePin = async (id: string, pinned: boolean) => {
    const res = await api.patch<Conversation>(`/conversations/${id}`, { pinned: !pinned });
    setConversations((prev) => sortConvs(prev.map((c) => (c._id === id ? res.data : c))));
  };

  const startRename = (c: Conversation) => {
    setRenamingId(c._id);
    setRenameText(c.title);
  };

  const saveRename = async (id: string) => {
    const title = renameText.trim();
    setRenamingId(null);
    if (!title) return;
    const res = await api.patch<Conversation>(`/conversations/${id}`, { title });
    setConversations((prev) => prev.map((c) => (c._id === id ? res.data : c)));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? conversations.filter((c) => c.title.toLowerCase().includes(q)) : conversations;
  }, [conversations, search]);

  const activeConv = conversations.find((c) => c._id === activeId);
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");

  return (
    <div className="flex h-screen bg-paper text-ink">
      {/* ---------- Sidebar ---------- */}
      <aside
        className={`flex shrink-0 flex-col overflow-hidden bg-sidebar transition-all duration-200 ${
          sidebarOpen ? "w-64 border-r border-line" : "w-0"
        }`}
      >
        <div className="flex items-center justify-between p-2">
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-muted hover:bg-brand-soft"
            title={t.hideSidebar}
          >☰</button>
          <button
            onClick={newChat}
            className="rounded-lg p-2 text-muted hover:bg-brand-soft"
            title={t.newChat}
          >✚</button>
        </div>

        {/* Tìm kiếm hội thoại */}
        <div className="px-2 pb-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchConversation}
            className="w-full rounded-lg border border-line bg-paper px-3 py-1.5 text-sm placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-brand/40"
          />
        </div>

        <nav className="chat-scroll flex-1 space-y-0.5 overflow-y-auto px-2">
          {filtered.length === 0 && (
            <p className="px-3 py-4 text-center text-xs text-muted">
              {search ? t.noConversationsFound : t.noConversations}
            </p>
          )}
          {filtered.map((c) => (
            <div
              key={c._id}
              className={`group flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm ${
                c._id === activeId ? "bg-brand-soft font-medium" : "hover:bg-brand-soft/60"
              }`}
              onClick={() => renamingId !== c._id && openConversation(c._id)}
            >
              {c.pinned && <span className="shrink-0 text-[11px]" title={t.pinned}>📌</span>}
              {renamingId === c._id ? (
                <input
                  autoFocus
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={() => saveRename(c._id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveRename(c._id);
                    if (e.key === "Escape") setRenamingId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="min-w-0 flex-1 rounded border border-line bg-paper px-1 py-0.5 text-sm outline-none"
                />
              ) : (
                <span className="flex-1 truncate">{c.title}</span>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  setMenu(menu?.id === c._id ? null : { id: c._id, x: r.right, y: r.bottom });
                }}
                className={`shrink-0 rounded px-1 text-muted hover:text-ink ${
                  menu?.id === c._id ? "block" : "hidden group-hover:block"
                }`}
                title={t.options}
              >⋯</button>
            </div>
          ))}
        </nav>

        {/* Thông tin người dùng */}
        <div className="relative border-t border-line p-2">
          <button
            onClick={() => setUserMenu((v) => !v)}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-brand-soft"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-semibold text-brand-fg">
              {(user?.name || "?").charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{user?.name}</span>
              <span className="block truncate text-xs text-muted">
                {user?.role === "admin" ? t.adminRole : t.userRole}
              </span>
            </span>
          </button>

          {userMenu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setUserMenu(false)} />
              <div className="absolute bottom-14 left-2 right-2 z-40 overflow-hidden rounded-xl border border-line bg-paper py-1 shadow-lg">
                <p className="truncate px-3 py-2 text-xs text-muted">{user?.email}</p>
                <Link to="/documents" className="block px-3 py-2 text-sm hover:bg-brand-soft">
                  {t.manageDocuments}
                </Link>
                <Link to="/proposals" className="block px-3 py-2 text-sm hover:bg-brand-soft">
                  📝 Tạo Proposal
                </Link>
                <button
                  onClick={() => { toggle(); setUserMenu(false); }}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-brand-soft"
                >
                  {theme === "dark" ? t.lightTheme : t.darkTheme}
                </button>
                <div className="px-3 py-2">
                  <p className="text-xs font-medium text-muted">🌐 {t.language}</p>
                  <div className="mt-1 space-y-0.5">
                    <button
                      onClick={() => { setLocale("vi"); setUserMenu(false); }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-brand-soft ${locale === "vi" ? "font-medium text-brand" : ""}`}
                    >
                      {locale === "vi" ? "✓" : "\u2003"} Tiếng Việt
                    </button>
                    <button
                      onClick={() => { setLocale("en"); setUserMenu(false); }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-brand-soft ${locale === "en" ? "font-medium text-brand" : ""}`}
                    >
                      {locale === "en" ? "✓" : "\u2003"} English
                    </button>
                  </div>
                </div>
                <button
                  onClick={logout}
                  className="block w-full px-3 py-2 text-left text-sm text-red-500 hover:bg-brand-soft"
                >
                  {t.logout}
                </button>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* ---------- Khung chat ---------- */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3">
          {!sidebarOpen && (
            <>
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg p-2 text-muted hover:bg-brand-soft"
                title={t.showSidebar}
              >☰</button>
              <button
                onClick={newChat}
                className="rounded-lg p-2 text-muted hover:bg-brand-soft"
                title={t.newChat}
              >✚</button>
            </>
          )}
          <h1 className="truncate text-sm font-medium">{activeConv?.title || t.docAssistant}</h1>
        </header>

        {/* Danh sách tin nhắn */}
        <div className="chat-scroll flex-1 overflow-y-auto">
          {messages.length === 0 && !typing ? (
            <div className="grid h-full place-items-center px-6 text-center">
              <div>
                <p className="text-2xl font-semibold">{t.welcomeTitle}</p>
                <p className="mt-2 text-sm text-muted">
                  {t.welcomeSubtitle}
                </p>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-3xl px-4 py-6">
              {messages.map((m) =>
                m.role === "user" ? (
                  <div key={m._id} className="mb-6 flex justify-end">
                    <div className="max-w-[80%] whitespace-pre-wrap rounded-3xl bg-brand-soft px-4 py-2.5 text-[15px] leading-7">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div key={m._id} className="mb-6 flex gap-3">
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-xs">
                      ✦
                    </span>
                    <div className="md min-w-0 flex-1">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {streamId === m._id ? m.content.slice(0, shown) : m.content}
                      </ReactMarkdown>
                      {streamId === m._id && (
                        <span className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-ink align-middle" />
                      )}
                    </div>
                  </div>
                )
              )}

              {typing && (
                <div className="mb-6 flex gap-3">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-xs">
                    ✦
                  </span>
                  <div className="flex items-center gap-2 pt-1.5">
                    {progress && <span className="animate-pulse text-sm text-muted">{translateProgress(progress)}</span>}
                    <span className="flex items-center gap-1">
                      <span className="dot h-2 w-2 rounded-full bg-muted" />
                      <span className="dot h-2 w-2 rounded-full bg-muted" />
                      <span className="dot h-2 w-2 rounded-full bg-muted" />
                    </span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Gợi ý câu hỏi tiếp theo */}
        {lastAssistant?.suggestions && lastAssistant.suggestions.length > 0 && !typing && !streamId && (
          <div className="mx-auto flex w-full max-w-3xl flex-wrap gap-2 px-4 pb-2">
            {lastAssistant.suggestions.map((s, i) => (
              <button
                key={i}
                onClick={() => send(s)}
                className="rounded-full border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:bg-brand-soft hover:text-ink"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Tài liệu đã đính kèm trong hội thoại */}
        {activeId && attachedDocs.length > 0 && (
          <div className="mx-auto flex w-full max-w-3xl flex-wrap gap-1.5 px-4 pb-2">
            {attachedDocs.map((d) => (
              <span
                key={d._id}
                className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted"
              >
                📎 {d.fileName}
                {(d.status === "processing" || d.status === "uploaded") && ` (${t.processing})`}
                {d.status === "failed" && ` (${t.error})`}
              </span>
            ))}
          </div>
        )}

        {/* Ô nhập kiểu ChatGPT */}
        <div className="px-4 pb-4">
          <div className="mx-auto w-full max-w-3xl">
            <div className="flex items-end gap-2 rounded-3xl border border-line bg-surface px-3 py-2 shadow-sm focus-within:border-muted">
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,.doc,.txt,.md"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && attachFile(e.target.files[0])}
              />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-soft disabled:opacity-40"
                title={t.attachDocument}
              >
                {uploading ? "…" : "📎"}
              </button>
              <textarea
                ref={taRef}
                rows={1}
                value={input}
                placeholder={t.chatPlaceholder}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                className="chat-scroll max-h-[200px] flex-1 resize-none bg-transparent py-2 text-[15px] leading-6 outline-none placeholder:text-muted"
              />
              <button
                onClick={() => send()}
                disabled={!input.trim()}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-brand-fg hover:bg-brand-dark disabled:opacity-30"
                title={t.send}
              >
                ↑
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-muted">
              {t.chatDisclaimer}
            </p>
          </div>
        </div>
      </main>

      {/* Menu tùy chọn cho hội thoại (ghim / đổi tên / xóa) */}
      {menu && (() => {
        const c = conversations.find((x) => x._id === menu.id);
        if (!c) return null;
        return (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setMenu(null)} />
            <div
              className="fixed z-40 w-40 overflow-hidden rounded-xl border border-line bg-paper py-1 shadow-lg"
              style={{ top: menu.y + 4, left: Math.max(8, menu.x - 160) }}
            >
              <button
                onClick={() => { togglePin(c._id, !!c.pinned); setMenu(null); }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-brand-soft"
              >{c.pinned ? t.unpin : t.pin}</button>
              <button
                onClick={() => { startRename(c); setMenu(null); }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-brand-soft"
              >{t.rename}</button>
              <button
                onClick={() => { removeConversation(c._id); setMenu(null); }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-500 hover:bg-brand-soft"
              >{t.deleteConversation}</button>
            </div>
          </>
        );
      })()}
    </div>
  );
}
