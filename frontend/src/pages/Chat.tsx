import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import type { Conversation, Doc, Message } from "../lib/types";

export default function Chat() {
  const { user, logout } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [attachedDocs, setAttachedDocs] = useState<Doc[]>([]);
  const [uploading, setUploading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // ----- Danh sách hội thoại -----
  useEffect(() => {
    api.get<Conversation[]>("/conversations").then((r) => {
      setConversations(r.data);
      if (r.data[0]) setActiveId(r.data[0]._id);
    });
  }, []);

  // ----- Socket.IO -----
  useEffect(() => {
    const socket = getSocket();
    const onNew = (msg: Message) => {
      if (msg.conversationId !== activeId) return;
      setMessages((prev) => [...prev, msg]);
      if (msg.role === "assistant") setTyping(false);
    };
    const onTyping = () => setTyping(true);
    socket.on("new_message", onNew);
    socket.on("bot_typing", onTyping);
    return () => {
      socket.off("new_message", onNew);
      socket.off("bot_typing", onTyping);
    };
  }, [activeId]);

  // ----- Đổi hội thoại -> load messages + join room -----
  useEffect(() => {
    if (!activeId) return;
    api.get<Message[]>(`/conversations/${activeId}/messages`).then((r) => setMessages(r.data));
    getSocket().emit("join_conversation", activeId);
    setTyping(false);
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
    if (!activeId) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("conversationId", activeId);
      await api.post("/documents", form);
      loadAttachedDocs(activeId);
    } catch (err: any) {
      alert(err.response?.data?.message || "Đính kèm tài liệu thất bại");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing]);

  const newConversation = async () => {
    const res = await api.post<Conversation>("/conversations");
    setConversations((prev) => [res.data, ...prev]);
    setActiveId(res.data._id);
    setMessages([]);
  };

  const send = (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || !activeId) return;
    getSocket().emit("send_message", { conversationId: activeId, content });
    setInput("");
  };

  const removeConversation = async (id: string) => {
    await api.delete(`/conversations/${id}`);
    setConversations((prev) => prev.filter((c) => c._id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");

  return (
    <div className="flex h-screen">
      {/* ---- Sidebar ---- */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-line bg-surface">
        <div className="border-b border-line p-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand">Trợ lý tài liệu</p>
          <p className="mt-1 truncate text-sm text-muted">{user?.name}</p>
        </div>
        <div className="p-3">
          <Button onClick={newConversation} className="w-full">+ Hội thoại mới</Button>
        </div>
        <nav className="chat-scroll flex-1 space-y-1 overflow-y-auto px-3">
          {conversations.map((c) => (
            <div
              key={c._id}
              className={`group flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm ${
                c._id === activeId ? "bg-brand-soft font-medium text-brand-dark" : "hover:bg-paper"
              }`}
              onClick={() => setActiveId(c._id)}
            >
              <span className="truncate">{c.title}</span>
              <button
                onClick={(e) => { e.stopPropagation(); removeConversation(c._id); }}
                className="hidden text-muted hover:text-red-600 group-hover:block"
                aria-label="Xóa hội thoại"
              >✕</button>
            </div>
          ))}
        </nav>
        <div className="space-y-2 border-t border-line p-3">
          <Link to="/documents"><Button variant="outline" className="w-full">📄 Quản lý tài liệu</Button></Link>
          <Button variant="ghost" onClick={logout} className="w-full text-muted">Đăng xuất</Button>
        </div>
      </aside>

      {/* ---- Khung chat ---- */}
      <main className="flex flex-1 flex-col">
        <div className="chat-scroll flex-1 overflow-y-auto p-6">
          {!activeId && (
            <div className="grid h-full place-items-center text-center text-muted">
              <div>
                <p className="text-lg font-medium text-ink">Xin chào 👋</p>
                <p className="mt-1 text-sm">Tạo hội thoại mới để bắt đầu hỏi về tài liệu sản phẩm.</p>
              </div>
            </div>
          )}
          <div className="mx-auto max-w-3xl space-y-4">
            {messages.map((m) => (
              <div key={m._id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user" ? "bg-brand text-white" : "border border-line bg-surface"
                  }`}
                >
                  {m.content}
                  {/* Nguồn tài liệu */}
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-2">
                      {m.sources.map((s, i) => (
                        <span key={i} className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs text-brand-dark">
                          📄 {s.fileName} · đoạn {s.chunkIndex}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-muted">
                  Đang tra cứu tài liệu…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {/* Gợi ý câu hỏi tiếp theo */}
        {lastAssistant?.suggestions && lastAssistant.suggestions.length > 0 && !typing && (
          <div className="mx-auto flex w-full max-w-3xl flex-wrap gap-2 px-6 pb-2">
            {lastAssistant.suggestions.map((s, i) => (
              <button
                key={i}
                onClick={() => send(s)}
                className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted transition-colors hover:border-brand hover:text-brand"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Tài liệu đính kèm riêng của hội thoại (chỉ user thường — admin quản lý qua trang Tài liệu) */}
        {user?.role !== "admin" && activeId && attachedDocs.length > 0 && (
          <div className="mx-auto flex w-full max-w-3xl flex-wrap gap-1.5 px-6 pb-2">
            {attachedDocs.map((d) => (
              <span key={d._id} className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs text-brand-dark">
                📎 {d.fileName}{d.status === "processing" && " (đang xử lý…)"}
              </span>
            ))}
          </div>
        )}

        {/* Ô nhập */}
        <div className="border-t border-line bg-surface p-4">
          <div className="mx-auto flex max-w-3xl gap-2">
            {user?.role !== "admin" && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.docx,.doc,.txt,.md"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && attachFile(e.target.files[0])}
                />
                <Button
                  variant="outline"
                  onClick={() => fileRef.current?.click()}
                  disabled={!activeId || uploading}
                  title="Đính kèm tài liệu vào cuộc hội thoại này"
                >
                  {uploading ? "…" : "📎"}
                </Button>
              </>
            )}
            <Input
              placeholder={activeId ? "Nhập câu hỏi về sản phẩm…" : "Hãy tạo hội thoại mới trước"}
              value={input}
              disabled={!activeId}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
            />
            <Button onClick={() => send()} disabled={!activeId || !input.trim()}>Gửi</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
