import axios from "axios";
import Cookies from "js-cookie";

// Mọi request đi qua Nginx gateway (cùng origin)
export const api = axios.create({ baseURL: "/api" });

api.interceptors.request.use((config) => {
  const token = Cookies.get("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !location.pathname.startsWith("/login")) {
      Cookies.remove("token");
      location.href = "/login";
    }
    return Promise.reject(err);
  }
);
