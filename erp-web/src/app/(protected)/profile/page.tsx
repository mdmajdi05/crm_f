"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, KeyRound, LogOut, Mail, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import {
  type ChangePasswordValues,
  changePasswordSchema,
  type ProfileValues,
  profileSchema,
} from "@/features/auth/schemas";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useChangePasswordMutation,
  useGetSessionsQuery,
  useGetTeamsQuery,
  useLogoutAllMutation,
  useRevokeSessionMutation,
  useUpdateProfileMutation,
  useUploadAvatarMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { SessionInfo } from "@/types/api";

export default function ProfilePage() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [avatar, setAvatar] = useState<string | undefined>(currentUser.me.avatarUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [sessionTarget, setSessionTarget] = useState<SessionInfo | null>(null);
  const [updateProfile] = useUpdateProfileMutation();
  const [changePassword] = useChangePasswordMutation();
  const [logoutAll] = useLogoutAllMutation();
  const [revokeSession, { isLoading: revoking }] = useRevokeSessionMutation();
  const [uploadAvatar] = useUploadAvatarMutation();
  const { data: teams = [] } = useGetTeamsQuery(undefined, {
    skip: !can(currentUser.me, "crm.teams.view"),
  });
  const { data: sessions = [], isLoading: loadingSessions } = useGetSessionsQuery();

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: currentUser.me.name,
      email: currentUser.me.email,
      phone: currentUser.me.phone ?? "",
    },
  });

  const passwordForm = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const team = teams.find((item) => item.id === currentUser.me.teamId);

  async function revokeDevice() {
    if (!sessionTarget) return;
    const target = sessionTarget;
    try {
      const result = await revokeSession(target.id).unwrap();
      setSessionTarget(null);
      if (result.current) {
        // This device was signed out; drop the in-memory cache and return to sign-in.
        window.location.assign("/login");
        return;
      }
      dispatch(
        pushToast({
          tone: "success",
          title: "Device signed out",
          description: "That session can no longer refresh its access.",
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not sign out that session",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function saveProfile(values: ProfileValues) {
    setSavingProfile(true);
    try {
      await updateProfile({ name: values.name, phone: values.phone || undefined }).unwrap();
      dispatch(
        pushToast({
          tone: "success",
          title: "Profile updated",
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Profile update failed",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(values: ChangePasswordValues) {
    setSavingPassword(true);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      }).unwrap();
      passwordForm.reset();
      dispatch(
        pushToast({
          tone: "success",
          title: "Password changed",
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Password change failed",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        description="Your personal details, password and active sessions."
        eyebrow="Workspace"
        actions={<Badge tone="brand">{currentUser.label}</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar name={currentUser.me.name} src={avatar} size="lg" />
              <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-surface bg-[var(--ds-solid)] text-[var(--ds-accent-contrast)]">
                <Camera className="size-3" aria-hidden="true" />
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-xl font-semibold tracking-tight text-ink">
                {currentUser.me.name}
              </h2>
              <p className="truncate text-xs text-muted">{currentUser.me.email}</p>
              <p className="mt-1 text-xs text-muted">{team?.name ?? "No team"}</p>
            </div>
          </div>
          <div className="mt-5">
            <FileUpload
              label="Profile photo"
              hint="JPG, PNG or WebP · max 2 MB"
              accept="image/png,image/jpeg,image/webp"
              maxSize={2 * 1024 * 1024}
              onSelect={(file) => {
                if (!file) return;
                const formData = new FormData();
                formData.append("file", file);
                void uploadAvatar(formData)
                  .unwrap()
                  .then((result) => {
                    setAvatar(result.avatarUrl);
                    dispatch(pushToast({ tone: "success", title: "Profile photo updated" }));
                  })
                  .catch((error: unknown) => {
                    dispatch(
                      pushToast({
                        tone: "error",
                        title: "Photo upload failed",
                        description: apiErrorMessage(error),
                      }),
                    );
                  });
              }}
            />
          </div>
          <dl className="mt-5 space-y-2.5 border-t border-line pt-4 text-xs">
            <Row label="Role" value={currentUser.me.role.replace("_", " ")} />
            <Row label="Modules" value={currentUser.me.modules.join(" · ")} />
            <Row label="Permissions" value={`${currentUser.me.permissions.length} granted`} />
            <Row label="Session" value="Secure cookie" />
          </dl>
        </section>

        <section className="rounded-xl border border-line bg-surface p-6 shadow-card lg:col-span-2">
          <div className="mb-5 flex items-center gap-2.5 border-b border-line pb-4">
            <span className="flex size-9 items-center justify-center rounded-lg border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
              <UserRound className="size-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
              Personal details
            </h2>
          </div>
          <form onSubmit={profileForm.handleSubmit(saveProfile)} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                error={profileForm.formState.errors.name?.message}
                {...profileForm.register("name")}
              />
              <Input
                label="Phone"
                error={profileForm.formState.errors.phone?.message}
                {...profileForm.register("phone")}
              />
            </div>
            <Input
              label="Email"
              type="email"
              leftIcon={<Mail className="size-4" aria-hidden="true" />}
              hint="Only a super-admin can change your sign-in address."
              disabled
              {...profileForm.register("email")}
            />
            <div className="flex justify-end">
              <Button type="submit" loading={savingProfile}>
                Save changes
              </Button>
            </div>
          </form>

          <div className="mt-6 border-t border-line pt-5">
            <div className="mb-5 flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-lg border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
                <KeyRound className="size-4" aria-hidden="true" />
              </span>
              <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
                Change password
              </h2>
            </div>
            <form
              onSubmit={passwordForm.handleSubmit(savePassword)}
              className="space-y-4"
              noValidate
            >
              <Input
                label="Current password"
                type="password"
                autoComplete="current-password"
                error={passwordForm.formState.errors.currentPassword?.message}
                {...passwordForm.register("currentPassword")}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  error={passwordForm.formState.errors.newPassword?.message}
                  {...passwordForm.register("newPassword")}
                />
                <Input
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  error={passwordForm.formState.errors.confirmPassword?.message}
                  {...passwordForm.register("confirmPassword")}
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="outline" loading={savingPassword}>
                  Update password
                </Button>
              </div>
            </form>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger-50 text-danger-600 ring-1 ring-inset ring-danger-100">
              <Smartphone className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
                Sessions
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Each device that signed in holds its own session. Sign out any one device, or sign
                out everywhere if you suspect a session was shared or stolen.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => setSignOutOpen(true)}
            icon={<LogOut className="size-4" aria-hidden="true" />}
          >
            Sign out of all devices
          </Button>
        </div>

        {loadingSessions ? (
          <p className="mt-4 border-t border-line pt-4 text-xs text-muted">Loading sessions…</p>
        ) : sessions.length === 0 ? (
          <p className="mt-4 border-t border-line pt-4 text-xs text-muted">
            No active device sessions found.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    <span>{session.current ? "This device" : "Signed-in device"}</span>
                    {session.current ? <Badge tone="success">Current</Badge> : null}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Signed in {formatDateTime(session.createdAt)} · Expires{" "}
                    {formatDateTime(session.expiresAt)}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSessionTarget(session)}
                  icon={<LogOut className="size-3.5" aria-hidden="true" />}
                >
                  {session.current ? "Sign out this device" : "Sign out device"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface/70 p-3.5 text-xs leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success-600" aria-hidden="true" />
        Tokens live in httpOnly cookies. Nothing sensitive is written to localStorage.
      </div>

      <ConfirmDialog
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        onConfirm={async () => {
          try {
            await logoutAll().unwrap();
            setSignOutOpen(false);
            router.replace("/login");
          } catch (error) {
            dispatch(
              pushToast({
                tone: "error",
                title: "Could not revoke sessions",
                description: apiErrorMessage(error),
              }),
            );
          }
        }}
        title="Sign out of all devices?"
        description="Every active session will be invalidated. You will need to sign in again."
        confirmLabel="Revoke sessions"
      />

      <ConfirmDialog
        open={Boolean(sessionTarget)}
        onClose={() => setSessionTarget(null)}
        onConfirm={revokeDevice}
        loading={revoking}
        title={sessionTarget?.current ? "Sign out this device?" : "Sign out this signed-in device?"}
        description={
          sessionTarget?.current
            ? "This browser will be signed out immediately and you will return to the sign-in screen."
            : "That device loses access as soon as its current access token is checked, and it cannot refresh the session."
        }
        confirmLabel="Sign out device"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="truncate font-medium capitalize text-ink">{value.toLowerCase()}</dd>
    </div>
  );
}
