import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { api } from "../lib/api";
import type { Doc, Proposal } from "../lib/types";

const genStatus: Record<Proposal["status"], { text: string; cls: string }> = {
  processing: { text: "Đang tạo…", cls: "bg-amber-100 text-amber-700" },
  done: { text: "Sẵn sàng", cls: "bg-emerald-100 text-emerald-700" },
  failed: { text: "Lỗi", cls: "bg-red-100 text-red-700" },
};

export default function Proposals() {
  const [templates, setTemplates] = useState<Doc[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [requirements, setRequirements] = useState("");
  const [uploading, setUploading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const loadTemplates = () =>
    api.get<Doc[]>("/proposals/templates").then((r) => {
      setTemplates(r.data);
      if (r.data[0] && !templateId) setTemplateId(r.data[0]._id);
    });
  const loadProposals = () => api.get<Proposal[]>("/proposals").then((r) => setProposals(r.data));

  useEffect(() => {
    loadTemplates();
    loadProposals();
    const timer = setInterval(() => {
      loadTemplates();
      loadProposals();
    }, 4000); // poll trạng thái xử lý
    return () => clearInterval(timer);
  }, []);

  const uploadTemplate = async (file: File) => {
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("kind", "template");
      const res = await api.post<Doc>("/documents", form);
      await loadTemplates();
      setTemplateId(res.data._id);
    } catch (err: any) {
      setError(err.response?.data?.message || "Tải mẫu thất bại");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const create = async () => {
    setCreating(true);
    setError("");
    try {
      await api.post("/proposals", { templateDocId: templateId, requirements });
      setRequirements("");
      await loadProposals();
    } catch (err: any) {
      setError(err.response?.data?.message || "Tạo proposal thất bại");
    } finally {
      setCreating(false);
    }
  };

  const download = (id: string) => {
    // dùng thẻ a để giữ header tải; kèm token qua query? -> api gắn Authorization nên fetch blob
    api
      .get(`/proposals/${id}/download`, { responseType: "blob" })
      .then((r) => {
        const url = URL.createObjectURL(r.data);
        const a = document.createElement("a");
        a.href = url;
        a.download = "proposal.docx";
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch(() => setError("Không tải được file"));
  };

  const removeProposal = async (id: string) => {
    await api.delete(`/proposals/${id}`);
    loadProposals();
  };

  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand">Công cụ</p>
          <h1 className="mt-1 text-2xl font-bold">Tạo Proposal</h1>
        </div>
        <Link to="/"><Button variant="outline">← Quay lại chat</Button></Link>
      </div>

      <Card className="mt-6 space-y-4 p-6">
        {/* Chọn / tải mẫu */}
        <div>
          <label className="mb-1 block text-sm font-medium">Mẫu proposal (.docx)</label>
          <div className="flex gap-2">
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm"
            >
              {templates.length === 0 && <option value="">— Chưa có mẫu, hãy tải lên —</option>}
              {templates.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.fileName}{t.status !== "indexed" ? " (đang xử lý…)" : ""}
                </option>
              ))}
            </select>
            <input
              ref={fileRef}
              type="file"
              accept=".docx"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && uploadTemplate(e.target.files[0])}
            />
            <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? "Đang tải…" : "Tải mẫu lên"}
            </Button>
          </div>
        </div>

        {/* Yêu cầu */}
        <div>
          <label className="mb-1 block text-sm font-medium">Yêu cầu / thông tin</label>
          <textarea
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            rows={6}
            placeholder="Ví dụ: Viết proposal giải pháp an ninh mạng cho Ngân hàng ABC, gồm kiểm thử xâm nhập, giám sát SOC 24/7, tuân thủ OWASP…"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <Button
          onClick={create}
          disabled={creating || !templateId || !requirements.trim()}
          className="w-full"
        >
          {creating ? "Đang gửi yêu cầu…" : "Tạo proposal"}
        </Button>
      </Card>

      {/* Danh sách proposal đã tạo */}
      <div className="mt-6 space-y-3">
        {proposals.length === 0 && (
          <p className="text-center text-sm text-muted">Chưa có proposal nào.</p>
        )}
        {proposals.map((p) => (
          <Card key={p._id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="truncate font-medium">{p.resultFileName || p.fileName}</p>
              <p className="mt-0.5 line-clamp-1 text-xs text-muted">{p.requirements}</p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${genStatus[p.status].cls}`}>
                {genStatus[p.status].text}
              </span>
              {p.status === "done" && (
                <button onClick={() => download(p._id)} className="text-sm font-medium text-brand hover:underline">
                  Tải .docx
                </button>
              )}
              <button onClick={() => removeProposal(p._id)} className="text-sm text-muted hover:text-red-600">
                Xóa
              </button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
