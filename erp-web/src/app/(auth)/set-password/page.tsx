"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type SetPasswordValues, setPasswordSchema } from "@/features/auth/schemas";
import { ensureCsrfCookie } from "@/lib/csrf";
import { useSetPasswordMutation } from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";

export default function SetPasswordPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");
  const [setPassword] = useSetPasswordMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SetPasswordValues>({
    resolver: zodResolver(setPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  async function onSubmit(values: SetPasswordValues) {
    setFormError("");
    const setupToken = sessionStorage.getItem("erp.setupToken");
    if (!setupToken) {
      setFormError("Your setup link is missing or expired. Request a new code.");
      return;
    }
    setSubmitting(true);
    try {
      await ensureCsrfCookie();
      await setPassword({ setupToken, password: values.password }).unwrap();
      sessionStorage.removeItem("erp.setupToken");
      sessionStorage.removeItem("erp.otp.email");
      sessionStorage.removeItem("erp.otp.purpose");
      dispatch(
        pushToast({
          tone: "success",
          title: "Password set",
          description: "Sign in with your new password to continue.",
        }),
      );
      router.push("/login");
    } catch (requestError) {
      setFormError(
        requestError && typeof requestError === "object" && "message" in requestError
          ? String(requestError.message)
          : "Unable to set your password.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <span className="flex size-10 items-center justify-center rounded-lg border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
        <LockKeyhole className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-display text-4xl leading-tight text-ink">Set your password</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        This is the last step after an invite or a reset. Use at least 10 characters with upper and
        lower case and a number.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-4" noValidate>
        {formError ? (
          <p role="alert" className="text-xs text-danger-700">
            {formError}
          </p>
        ) : null}
        <Input
          label="New password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          error={errors.password?.message}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="rounded-full p-1.5 text-muted transition hover:bg-subtle hover:text-ink"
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
        <Input
          label="Confirm new password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />
        <Button type="submit" className="w-full" size="lg" loading={submitting}>
          Save password
        </Button>
      </form>

      <ul className="mt-6 space-y-2 rounded-xl border border-line bg-subtle/50 p-4 text-xs leading-relaxed text-muted">
        <li>• Never reuse a password from another service.</li>
        <li>• Admins never see or type your password.</li>
        <li>• Sessions are httpOnly cookies in production, never localStorage.</li>
      </ul>

      <p className="mt-6 text-xs text-muted">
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
