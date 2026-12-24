"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type LoginValues, loginSchema } from "@/features/auth/schemas";
import { ensureCsrfCookie } from "@/lib/csrf";
import { useLoginMutation } from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";

export default function LoginPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [flash, setFlash] = useState("");
  const [login] = useLoginMutation();

  useEffect(() => {
    try {
      const message = sessionStorage.getItem("erp.flash");
      if (message) {
        setFlash(message);
        sessionStorage.removeItem("erp.flash");
      }
    } catch {
      // Storage may be unavailable; a missing notice is harmless.
    }
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  async function onSubmit(values: LoginValues) {
    setLoginError("");
    setSubmitting(true);
    try {
      await ensureCsrfCookie();
      await login(values).unwrap();
      dispatch(pushToast({ tone: "success", title: "Signed in" }));
      router.replace("/");
    } catch (error) {
      const message =
        error && typeof error === "object" && "message" in error
          ? String(error.message)
          : "Unable to sign in. Check your credentials and API connection.";
      setLoginError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-4xl leading-tight text-ink">Welcome back</h1>
      <p className="mt-2.5 text-sm leading-relaxed text-muted">
        Use the work account your administrator created. There is no public sign-up.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
        <Input
          label="Email"
          type="email"
          autoComplete="username"
          placeholder="you@company.example"
          leftIcon={<Mail className="size-4" aria-hidden="true" />}
          error={errors.email?.message}
          {...register("email")}
        />
        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Your password"
          leftIcon={<KeyRound className="size-4" aria-hidden="true" />}
          error={errors.password?.message}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          }
          {...register("password")}
        />

        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-[var(--ds-accent)] underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        {flash ? (
          <p
            role="status"
            className="rounded-lg border border-line bg-subtle px-3.5 py-3 text-xs leading-relaxed text-muted"
          >
            {flash}
          </p>
        ) : null}

        {loginError ? (
          <p
            role="alert"
            className="rounded-lg border border-danger-100 bg-danger-50 px-3.5 py-3 text-xs leading-relaxed text-danger-700"
          >
            {loginError}
          </p>
        ) : null}

        <Button type="submit" className="w-full" size="lg" loading={submitting}>
          Sign in
        </Button>
      </form>

      <p className="mt-7 border-t border-line pt-5 text-xs leading-relaxed text-muted">
        Locked out? Ask a super-admin to resend your invite from user management.
      </p>
    </div>
  );
}
