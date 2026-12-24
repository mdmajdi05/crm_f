"use client";

import { RefreshCw, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OtpInput } from "@/features/auth/otp-input";
import { ensureCsrfCookie } from "@/lib/csrf";
import { useSendOtpMutation, useVerifyOtpMutation } from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

export default function VerifyOtpPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [expiresIn, setExpiresIn] = useState(600);
  const [cooldown, setCooldown] = useState(60);
  const [email, setEmail] = useState("");
  const [purpose, setPurpose] = useState<"VERIFY_EMAIL" | "RESET_PASSWORD">("VERIFY_EMAIL");
  const [sendOtp] = useSendOtpMutation();
  const [verifyOtp] = useVerifyOtpMutation();

  useEffect(() => {
    setEmail(sessionStorage.getItem("erp.otp.email") ?? "");
    setPurpose(
      sessionStorage.getItem("erp.otp.purpose") === "RESET_PASSWORD"
        ? "RESET_PASSWORD"
        : "VERIFY_EMAIL",
    );
    const timer = setInterval(() => {
      setExpiresIn((value) => Math.max(0, value - 1));
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  async function onSubmit() {
    if (code.length !== 6) {
      setError("Enter all six digits.");
      return;
    }
    if (!email.trim()) {
      setError("Enter the email address that received the code.");
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      await ensureCsrfCookie();
      const { setupToken } = await verifyOtp({ email, purpose, code }).unwrap();
      sessionStorage.setItem("erp.setupToken", setupToken);
      router.push("/set-password");
    } catch (requestError) {
      setError(
        requestError && typeof requestError === "object" && "message" in requestError
          ? String(requestError.message)
          : "Unable to verify this code.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function resend() {
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    try {
      await ensureCsrfCookie();
      await sendOtp({ email, purpose }).unwrap();
      setCooldown(60);
      setExpiresIn(600);
      setCode("");
      setError(undefined);
      dispatch(pushToast({ tone: "success", title: "A new code was sent" }));
    } catch (requestError) {
      setError(
        requestError && typeof requestError === "object" && "message" in requestError
          ? String(requestError.message)
          : "Unable to resend the code.",
      );
    }
  }

  return (
    <div>
      <span className="flex size-10 items-center justify-center rounded-lg border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
        <ShieldCheck className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-display text-4xl leading-tight text-ink">Verify your email</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Enter the email address that received your six-digit code, then paste or type the code
        below.
      </p>

      <div className="mt-6 space-y-4">
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <OtpInput value={code} onChange={setCode} disabled={submitting} />
        {error ? (
          <p role="alert" className="text-xs text-danger-700">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            Code expires in <span className="font-medium text-ink">{formatClock(expiresIn)}</span>
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={resend}
            disabled={cooldown > 0}
            icon={<RefreshCw className="size-3.5" aria-hidden="true" />}
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
          </Button>
        </div>

        <Button className="w-full" size="lg" loading={submitting} onClick={onSubmit}>
          Verify and continue
        </Button>
      </div>

      <p className="mt-6 text-xs text-muted">
        Wrong account?{" "}
        <Link
          href="/login"
          className="font-semibold text-[var(--ds-accent)] underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
