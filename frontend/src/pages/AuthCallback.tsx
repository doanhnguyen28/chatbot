import Cookies from "js-cookie";
import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext";

export default function AuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useLanguage();

  useEffect(() => {
    const token = params.get("token");
    if (token) {
      Cookies.set("token", token, { expires: 7 });
      location.href = "/"; // reload để AuthContext gọi /auth/me
    } else {
      navigate("/login");
    }
  }, []);

  return <div className="grid h-screen place-items-center text-muted">{t.loggingIn}</div>;
}
