import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type { Doc } from "../lib/types";

const statusLabel: Record<Doc["status"], { text: string; cls: string }> = {
  uploaded: { text: "Đã tải lên", cls: "bg-gray-100 text-gray-600" },
  processing: { text: "Đang xử lý…", cls: "bg-amber-100 text-amber-700" },
  indexed: { text: "Sẵn sàng", cls: "bg-brand-soft text-brand-dark" },
  failed: { text: "Lỗi", cls: "bg-red-100 text-red-700" },
};

export default function Documents() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [docs, setDocs] = useState<Doc[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => api.get<Doc[]>("/documents").then((r) => setDocs(r.data));

  useEffect(() => {
    load();
    const timer = setInterval(load, 4000); // poll trạng thái xử lý
    return () => clearInterval(timer);
  }, []);

  const upload = async (file: File) => {
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      await api.post("/documents", form);
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Tải lên thất bại");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const remove = async (id: string) => {
    await api.delete(`/documents/${id}`);
    load();
  };

  const fmtSize = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand">Kho tri thức</p>
          <h1 className="mt-1 text-2xl font-bold">{isAdmin ? "Tài liệu dùng chung (toàn hệ thống)" : "Tài liệu của tôi"}</h1>
        </div>
        <Link to="/"><Button variant="outline">← Quay lại chat</Button></Link>
      </div>

      {isAdmin ? (
        <Card className="mt-6 p-6">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.doc,.txt,.md"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
          <div className="rounded-xl border-2 border-dashed border-line p-8 text-center">
            <p className="text-sm text-muted">Hỗ trợ PDF, DOCX, TXT, MD — tối đa 50 MB. Tài liệu admin nạp sẽ dùng chung cho mọi cuộc trò chuyện.</p>
            <Button onClick={() => fileRef.current?.click()} disabled={uploading} className="mt-3">
              {uploading ? "Đang tải lên…" : "Chọn tài liệu"}
            </Button>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          </div>
        </Card>
      ) : (
        <Card className="mt-6 p-6 text-center text-sm text-muted">
          Tài liệu riêng chỉ dùng được trong 1 cuộc hội thoại — hãy dùng nút 📎 ngay trong khung chat để đính kèm.
        </Card>
      )}

      <div className="mt-6 space-y-3">
        {docs.length === 0 && (
          <p className="text-center text-sm text-muted">Chưa có tài liệu nào. Tải tài liệu lên để chatbot có thể trả lời.</p>
        )}
        {docs.map((d) => (
          <Card key={d._id} className="flex items-center justify-between p-4">
            <div className="min-w-0">
              <p className="truncate font-medium">{d.fileName}</p>
              <p className="mt-0.5 text-xs text-muted">
                {fmtSize(d.size)}{d.chunkCount > 0 && ` · ${d.chunkCount} đoạn`} · {new Date(d.createdAt).toLocaleDateString("vi-VN")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusLabel[d.status].cls}`}>
                {statusLabel[d.status].text}
              </span>
              <button onClick={() => remove(d._id)} className="text-sm text-muted hover:text-red-600">Xóa</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
