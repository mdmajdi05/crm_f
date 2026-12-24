"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type ForgotPasswordValues, forgotPasswordSchema } from "@/features/auth/schemas";
import { ensureCsrfCookie } from "@/lib/csrf";
import { useSendOtpMutation } from "@/store/api";

export default function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [sendOtp] = useSendOtpMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotPasswordValues) {
    setRequestError("");
    setSubmitting(true);
    try {
      await ensureCsrfCookie();
      await sendOtp({ email: values.email, purpose: "RESET_PASSWORD" }).unwrap();
      sessionStorage.setItem("erp.otp.email", values.email);
      sessionStorage.setItem("erp.otp.purpose", "RESET_PASSWORD");
      setSubmitted(true);
    } catch (error) {
      setRequestError(
        error && typeof error === "object" && "message" in error
          ? String(error.message)
          : "Unable to send a reset code.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <span className="flex size-10 items-center justify-center rounded-lg border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
        <MailCheck className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-display text-4xl leading-tight text-ink">Reset your password</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Enter your work email and we will send a reset code. The message is the same whether or not
        an account exists.
      </p>

      {submitted ? (
        <div className="mt-7 rounded-xl border border-success-100 bg-success-50 p-4">
          <p className="font-display text-xl font-semibold text-success-700">Check your inbox</p>
          <p className="mt-1 text-sm leading-relaxed text-success-700/80">
            If an account exists for that address, a reset code is on its way. It expires in 10
            minutes.
          </p>
          <Link href="/verify-otp" className="mt-3 inline-block">
            <Button variant="outline" size="sm">
              Open the OTP screen
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          {requestError ? (
            <p role="alert" className="text-xs text-danger-700">
              {requestError}
            </p>
          ) : null}
          <Input
            label="Email"
            type="email"
            autoComplete="username"
            placeholder="you@company.example"
            error={errors.email?.message}
            {...register("email")}
          />
          <Button type="submit" className="w-full" size="lg" loading={submitting}>
            Send reset code
          </Button>
        </form>
      )}

      <p className="mt-6 text-xs text-muted">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-semibold text-[var(--ds-accent)] underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
