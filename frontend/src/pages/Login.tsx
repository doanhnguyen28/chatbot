import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { api } from "../lib/api";

export default function Login() {
  const { login } = useAuth();
  const { locale, setLocale, t } = useLanguage();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  const schema = z.object({
    email: z.string().email(t.emailInvalid),
    password: z.string().min(6, t.passwordMin),
  });
  type FormData = z.infer<typeof schema>;

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setError("");
    try {
      const res = await api.post("/auth/login", data);
      login(res.data.token, res.data.user);
      navigate("/");
    } catch (err: any) {
      setError(err.response?.data?.message || t.loginFailed);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <Card className="relative w-full max-w-md p-8">
        <button
          onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
          className="absolute right-4 top-4 rounded-lg px-2 py-1 text-xs text-muted hover:bg-brand-soft"
          title={t.switchLanguage}
        >
          {locale === "vi" ? "EN" : "VI"}
        </button>
        <p className="text-xs font-semibold uppercase tracking-widest text-brand">{t.appName}</p>
        <h1 className="mt-2 text-2xl font-bold">{t.login}</h1>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <Input placeholder={t.emailPlaceholder} type="email" {...register("email")} />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
          </div>
          <div>
            <Input placeholder={t.passwordPlaceholder} type="password" {...register("password")} />
            {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? t.loginSubmitting : t.login}
          </Button>
        </form>
        <a href="/api/auth/google" className="mt-3 block">
          <Button type="button" variant="outline" className="w-full">{t.continueWithGoogle}</Button>
        </a>
        <p className="mt-6 text-center text-sm text-muted">
          {t.noAccount} <Link to="/register" className="font-medium text-brand hover:underline">{t.register}</Link>
        </p>
      </Card>
    </div>
  );
}
