import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { api } from "../lib/api";
import type { Doc } from "../lib/types";

export default function Documents() {
  const { user } = useAuth();
  const { locale, t } = useLanguage();
  const isAdmin = user?.role === "admin";
  const [docs, setDocs] = useState<Doc[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const statusLabel: Record<string, { text: string; cls: string }> = {
    uploaded: { text: t.statusUploaded, cls: "bg-gray-100 text-gray-600" },
    processing: { text: t.statusProcessing, cls: "bg-amber-100 text-amber-700" },
    indexed: { text: t.statusIndexed, cls: "bg-brand-soft text-brand-dark" },
    failed: { text: t.statusFailed, cls: "bg-red-100 text-red-700" },
  };
  const statusOf = (s: string) => statusLabel[s] ?? { text: s, cls: "bg-gray-100 text-gray-600" };

  // Trang này chỉ quản lý tài liệu kiến thức; template & proposal đã sinh có trang riêng
  const load = () =>
    api
      .get<Doc[]>("/documents")
      .then((r) => setDocs(r.data.filter((d) => d.kind !== "template" && d.kind !== "generated")));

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
      setError(err.response?.data?.message || t.uploadFailed);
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
          <p className="text-xs font-semibold uppercase tracking-widest text-brand">{t.knowledgeBase}</p>
          <h1 className="mt-1 text-2xl font-bold">{isAdmin ? t.sharedDocuments : t.myDocuments}</h1>
        </div>
        <Link to="/"><Button variant="outline">{t.backToChat}</Button></Link>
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
            <p className="text-sm text-muted">{t.uploadHint}</p>
            <Button onClick={() => fileRef.current?.click()} disabled={uploading} className="mt-3">
              {uploading ? t.uploading : t.chooseDocument}
            </Button>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          </div>
        </Card>
      ) : (
        <Card className="mt-6 p-6 text-center text-sm text-muted">
          {t.privateDocHint}
        </Card>
      )}

      <div className="mt-6 space-y-3">
        {docs.length === 0 && (
          <p className="text-center text-sm text-muted">{t.noDocuments}</p>
        )}
        {docs.map((d) => (
          <Card key={d._id} className="flex items-center justify-between p-4">
            <div className="min-w-0">
              <p className="truncate font-medium">{d.fileName}</p>
              <p className="mt-0.5 text-xs text-muted">
                {fmtSize(d.size)}{d.chunkCount > 0 && ` · ${d.chunkCount} ${t.chunks}`} · {new Date(d.createdAt).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusOf(d.status).cls}`}>
                {statusOf(d.status).text}
              </span>
              <button onClick={() => remove(d._id)} className="text-sm text-muted hover:text-red-600">{t.deleteDoc}</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
