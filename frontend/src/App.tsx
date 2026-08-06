import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { useLanguage } from "./context/LanguageContext";
import AuthCallback from "./pages/AuthCallback";
import Chat from "./pages/Chat";
import Documents from "./pages/Documents";
import Proposals from "./pages/Proposals";
import Login from "./pages/Login";
import Register from "./pages/Register";

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useLanguage();
  if (loading) return <div className="grid h-screen place-items-center text-muted">{t.loading}</div>;
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/" element={<Protected><Chat /></Protected>} />
      {/* /c/<id> — mở đúng đoạn chat theo URL (giống ChatGPT) */}
      <Route path="/c/:id" element={<Protected><Chat /></Protected>} />
      <Route path="/documents" element={<Protected><Documents /></Protected>} />
      <Route path="/proposals" element={<Protected><Proposals /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
