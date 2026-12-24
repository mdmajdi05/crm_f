"use client";

import {
  ArrowLeft,
  CheckCircle2,
  Mail,
  Plus,
  PowerOff,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { teamOpenStats } from "@/lib/crm";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useAddTeamMembersMutation,
  useGetEmailsQuery,
  useGetTasksQuery,
  useGetTeamsQuery,
  useGetUsersQuery,
  useRemoveTeamMemberMutation,
  useUpdateTeamMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { User } from "@/types/api";

export function TeamDetailView({ id }: { id: string }) {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const me = currentUser.me;
  const { data: teams = [], isLoading, isError } = useGetTeamsQuery();
  const { data: users = [] } = useGetUsersQuery({ module: "CRM" });
  const { data: emails = [] } = useGetEmailsQuery({ limit: 100 });
  const { data: tasks = [] } = useGetTasksQuery();
  const [addMembers] = useAddTeamMembersMutation();
  const [removeMemberMutation] = useRemoveTeamMemberMutation();
  const [updateTeam] = useUpdateTeamMutation();
  const team = teams.find((item) => item.id === id);
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newMemberId, setNewMemberId] = useState("");
  const [removeTarget, setRemoveTarget] = useState<User | null>(null);
  const [removing, setRemoving] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  if (isLoading) return <p className="py-12 text-center text-sm text-muted">Loading team…</p>;

  if (isError || !team) {
    return (
      <EmptyState
        icon={Users}
        title={isError ? "Could not load team" : "Team not found"}
        description={
          isError
            ? "Check your CRM access or connection and try again."
            : "The team may have been removed."
        }
        action={
          <Link href="/workspace/crm/teams">
            <Button variant="outline">Back to teams</Button>
          </Link>
        }
      />
    );
  }

  const isAdmin = can(me, "crm.teams.manage");
  const isOwnTeam = team.leaderId === me.id;
  if (!can(me, "crm.teams.view") || (!isAdmin && !isOwnTeam)) {
    return (
      <AccessDenied
        title="You cannot open this team"
        description="Team leaders see their own team. Admins can open any team."
      />
    );
  }

  const canManage = can(me, "crm.teams.manage");
  const leader = users.find((user) => user.id === team.leaderId);
  const admin = users.find((user) => user.id === team.adminId);
  const members = team.memberIds
    .map((memberId) => users.find((user) => user.id === memberId))
    .filter((user): user is User => Boolean(user));
  const candidates = users.filter(
    (user) =>
      user.status === "ACTIVE" &&
      user.modules.includes("CRM") &&
      (user.memberships && user.memberships.length > 0
        ? user.memberships.some((item) => item.module === "CRM" && item.role === "MEMBER")
        : user.role === "MEMBER") &&
      !team.memberIds.includes(user.id),
  );
  const stats = teamOpenStats(emails, tasks, team.id);

  async function addMember() {
    if (!newMemberId) return;
    setAdding(true);
    try {
      await addMembers({ id, userIds: [newMemberId] }).unwrap();
      setAddOpen(false);
      const user = users.find((item) => item.id === newMemberId);
      setNewMemberId("");
      dispatch(pushToast({ tone: "success", title: `${user?.name ?? "Member"} added` }));
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not add team member",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setAdding(false);
    }
  }

  async function removeMember() {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await removeMemberMutation({ id, userId: removeTarget.id }).unwrap();
      dispatch(
        pushToast({
          tone: "success",
          title: `${removeTarget.name} removed`,
          description: "Their assigned emails stay with the team.",
        }),
      );
      setRemoveTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not remove team member",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setRemoving(false);
    }
  }

  async function deactivate() {
    setDeactivating(true);
    try {
      await updateTeam({ id, isActive: false }).unwrap();
      setDeactivateOpen(false);
      dispatch(pushToast({ tone: "success", title: "Team deactivated" }));
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not deactivate team",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/workspace/crm/teams">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Teams
          </Button>
        </Link>
      </div>

      <PageHeader
        title={team.name}
        description={`${team.type.toLowerCase()} team · created ${formatDate(team.createdAt)}`}
        eyebrow="CRM · Team"
        actions={
          <>
            <Badge tone={team.active ? "success" : "neutral"} dot>
              {team.active ? "active" : "inactive"}
            </Badge>
            <Link href={`/workspace/crm/emails?teamId=${team.id}`}>
              <Button
                variant="outline"
                size="sm"
                icon={<Mail className="size-4" aria-hidden="true" />}
              >
                Team emails
              </Button>
            </Link>
            {canManage ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAddOpen(true)}
                  disabled={!team.active || candidates.length === 0}
                  icon={<UserPlus className="size-4" aria-hidden="true" />}
                >
                  Add member
                </Button>
                {team.active ? (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setDeactivateOpen(true)}
                    icon={<PowerOff className="size-4" aria-hidden="true" />}
                  >
                    Deactivate
                  </Button>
                ) : null}
              </>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Members"
          value={members.length}
          hint="Excluding the leader"
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Open emails"
          value={stats.openEmails}
          hint="Every non-spam email in this team"
          icon={Mail}
          tone="warning"
        />
        <StatCard
          label="Open tasks"
          value={stats.openTasks}
          hint="To do or in progress"
          icon={CheckCircle2}
          tone="info"
        />
        <StatCard
          label="Type"
          value={team.type === "SALES" ? "Sales" : "Purchase"}
          hint={team.active ? "Accepting work" : "Inactive"}
          icon={Users}
          tone="success"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-sm font-semibold text-ink">Team leader</h2>
          <div className="mt-3 flex items-center gap-3">
            <Avatar name={leader?.name ?? "No leader"} size="md" />
            <div>
              <p className="text-sm font-medium text-ink">{leader?.name ?? "No leader"}</p>
              <p className="text-xs text-muted">{leader?.email ?? "—"}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            The leader assigns emails within the team, labels spam and valid, and creates tasks.
          </p>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-sm font-semibold text-ink">Admin</h2>
          <div className="mt-3 flex items-center gap-3">
            <Avatar name={admin?.name ?? "—"} size="md" />
            <div>
              <p className="text-sm font-medium text-ink">{admin?.name ?? "—"}</p>
              <p className="text-xs text-muted">{admin?.email ?? "—"}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            Admins create teams, add or remove members and can deactivate the team.
          </p>
        </section>
      </div>

      <section className="rounded-xl border border-line bg-surface shadow-card">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Members</h2>
          <span className="text-xs text-muted">{members.length} in team</span>
        </div>
        {members.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No members yet"
            description="Add CRM members so work can be assigned."
            action={
              canManage && team.active && candidates.length > 0 ? (
                <Button variant="outline" onClick={() => setAddOpen(true)}>
                  Add member
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <caption className="sr-only">Team members and their open work</caption>
              <thead className="bg-subtle/80 text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Member
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Open emails
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Open tasks
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Status
                  </th>
                  {canManage ? (
                    <th scope="col" className="px-4 py-3 font-semibold text-right">
                      Actions
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {members.map((member) => {
                  const openEmails = emails.filter(
                    (email) =>
                      email.teamId === team.id &&
                      email.assigneeId === member.id &&
                      email.label !== "SPAM",
                  ).length;
                  const openTasks = tasks.filter(
                    (task) => task.assigneeId === member.id && task.status !== "DONE",
                  ).length;
                  return (
                    <tr key={member.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={member.name} size="sm" />
                          <div>
                            <p className="text-sm font-medium text-ink">{member.name}</p>
                            <p className="text-xs text-muted">{member.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/workspace/crm/emails?assigneeId=${member.id}`}
                          className="text-sm font-medium text-brand-600 hover:text-brand-700"
                        >
                          {openEmails}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-ink">{openTasks}</td>
                      <td className="px-4 py-3">
                        <Badge tone={member.status === "ACTIVE" ? "success" : "warning"}>
                          {member.status.toLowerCase()}
                        </Badge>
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-danger-700 hover:bg-danger-50"
                            onClick={() => setRemoveTarget(member)}
                            icon={<Trash2 className="size-4" aria-hidden="true" />}
                          >
                            Remove
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add team member"
        description="Active CRM members who are not already in this team are listed."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setAddOpen(false)} disabled={adding}>
              Cancel
            </Button>
            <Button
              onClick={addMember}
              disabled={!newMemberId}
              loading={adding}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Add member
            </Button>
          </>
        }
      >
        <Select
          label="Member"
          placeholder="Choose a CRM member"
          options={candidates.map((user) => ({
            value: user.id,
            label: `${user.name} · ${user.email}`,
          }))}
          value={newMemberId}
          onChange={(event) => setNewMemberId(event.target.value)}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={removeMember}
        loading={removing}
        title={`Remove ${removeTarget?.name ?? "member"}?`}
        description="They lose access to this team's queue. Assigned emails remain until reassigned."
        confirmLabel="Remove member"
      />

      <ConfirmDialog
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onConfirm={deactivate}
        loading={deactivating}
        title={`Deactivate ${team.name}?`}
        description="The team stays in history, but new assignments should go to an active team."
        confirmLabel="Deactivate team"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
