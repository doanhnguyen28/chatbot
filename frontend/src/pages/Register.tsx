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

export default function Register() {
  const { login } = useAuth();
  const { locale, setLocale, t } = useLanguage();
  const navigate = useNavigate();
  const [step, setStep] = useState<"form" | "otp">("form");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");

  const schema = z
    .object({
      name: z.string().min(2, t.nameTooShort),
      email: z.string().email(t.emailInvalid),
      password: z.string().min(6, t.passwordMin),
      confirm: z.string(),
    })
    .refine((d) => d.password === d.confirm, { message: t.passwordMismatch, path: ["confirm"] });
  type FormData = z.infer<typeof schema>;

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setError("");
    try {
      await api.post("/auth/register", { name: data.name, email: data.email, password: data.password });
      setEmail(data.email);
      setStep("otp");
    } catch (err: any) {
      setError(err.response?.data?.message || t.registerFailed);
    }
  };

  const verifyOtp = async () => {
    setError("");
    try {
      const res = await api.post("/auth/verify-otp", { email, otp });
      login(res.data.token, res.data.user);
      navigate("/");
    } catch (err: any) {
      setError(err.response?.data?.message || t.otpInvalid);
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
        <h1 className="mt-2 text-2xl font-bold">{step === "form" ? t.createAccount : t.verifyEmail}</h1>

        {step === "form" ? (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <div>
              <Input placeholder={t.namePlaceholder} {...register("name")} />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
            </div>
            <div>
              <Input placeholder={t.emailPlaceholder} type="email" {...register("email")} />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
            <div>
              <Input placeholder={t.passwordPlaceholder} type="password" {...register("password")} />
              {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
            </div>
            <div>
              <Input placeholder={t.confirmPasswordPlaceholder} type="password" {...register("confirm")} />
              {errors.confirm && <p className="mt-1 text-xs text-red-600">{errors.confirm.message}</p>}
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? t.registerSubmitting : t.register}
            </Button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-muted">{t.otpSent} <b className="text-ink">{email}</b>.</p>
            <Input
              placeholder={t.enterOtp}
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              className="text-center text-lg tracking-[0.5em]"
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button onClick={verifyOtp} disabled={otp.length !== 6} className="w-full">{t.confirm}</Button>
          </div>
        )}

        <p className="mt-6 text-center text-sm text-muted">
          {t.hasAccount} <Link to="/login" className="font-medium text-brand hover:underline">{t.login}</Link>
        </p>
      </Card>
    </div>
  );
}
