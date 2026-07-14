import Cookies from "js-cookie";
import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

export default function AuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const token = params.get("token");
    if (token) {
      Cookies.set("token", token, { expires: 7 });
      location.href = "/"; // reload để AuthContext gọi /auth/me
    } else {
      navigate("/login");
    }
  }, []);

  return <div className="grid h-screen place-items-center text-muted">Đang đăng nhập…</div>;
}
