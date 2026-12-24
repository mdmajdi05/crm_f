"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Inbox, Mail, Plus, Users, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { type TeamValues, teamSchema } from "@/features/crm/schemas";
import { teamOpenStats } from "@/lib/crm";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateTeamMutation,
  useGetEmailsQuery,
  useGetTasksQuery,
  useGetTeamsQuery,
  useGetUsersQuery,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { TeamType } from "@/types/api";

export default function TeamsPage() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const me = currentUser.me;
  const { data: teams = [], isLoading, isError } = useGetTeamsQuery();
  const { data: users = [] } = useGetUsersQuery({ module: "CRM" });
  const { data: emails = [] } = useGetEmailsQuery({ limit: 100 });
  const { data: tasks = [] } = useGetTasksQuery();
  const [createTeamMutation] = useCreateTeamMutation();
  const [tab, setTab] = useState<"ALL" | TeamType>("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const canManage = can(me, "crm.teams.manage");
  const visibleTeams = can(me, "crm.teams.manage")
    ? teams
    : teams.filter((team) => team.leaderId === me.id);
  const filtered = visibleTeams.filter((team) => tab === "ALL" || team.type === tab);

  const form = useForm<TeamValues>({
    resolver: zodResolver(teamSchema),
    defaultValues: { name: "", type: "SALES", leaderId: "" },
  });

  if (!can(me, "crm.teams.view")) {
    return (
      <AccessDenied
        title="Teams are not available"
        description="Only admins and team leaders can browse teams."
      />
    );
  }

  const leaders = users.filter(
    (user) =>
      user.status === "ACTIVE" &&
      user.modules.includes("CRM") &&
      (user.memberships && user.memberships.length > 0
        ? user.memberships.some(
            (item) =>
              item.module === "CRM" && (item.role === "TEAM_LEADER" || item.role === "ADMIN"),
          )
        : user.role === "TEAM_LEADER" || user.role === "ADMIN"),
  );

  function openCreate() {
    form.reset({ name: "", type: "SALES", leaderId: leaders[0]?.id ?? "" });
    setCreateOpen(true);
  }

  async function createTeam(values: TeamValues) {
    setCreating(true);
    try {
      await createTeamMutation({
        name: values.name,
        department: values.type,
        leaderId: values.leaderId,
      }).unwrap();
      setCreateOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Team created",
          description: `${values.name} is ready for members.`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not create team",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setCreating(false);
    }
  }

  const totalMembers = visibleTeams.reduce((sum, team) => sum + team.memberIds.length, 0);
  const openEmails = visibleTeams.reduce(
    (sum, team) => sum + teamOpenStats(emails, tasks, team.id).openEmails,
    0,
  );
  const activeTeams = visibleTeams.filter((team) => team.active).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Teams"
        description={
          canManage
            ? "Sales and purchase teams, their leaders and members. Deactivate a team instead of deleting its history."
            : "Your team and each member's open emails and tasks."
        }
        eyebrow="CRM"
        actions={
          <>
            <Badge tone="brand">{currentUser.label}</Badge>
            {canManage ? (
              <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
                Create team
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Teams"
          value={visibleTeams.length}
          hint={`${activeTeams} active`}
          icon={UsersRound}
          tone="brand"
        />
        <StatCard
          label="Members"
          value={totalMembers}
          hint="Across visible teams"
          icon={Users}
          tone="info"
        />
        <StatCard
          label="Open emails"
          value={openEmails}
          hint="Non-spam emails in visible teams"
          icon={Inbox}
          tone="warning"
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          ariaLabel="Team type"
          className="shadow-none"
          items={[
            { id: "ALL", label: "All", count: visibleTeams.length },
            {
              id: "SALES",
              label: "Sales",
              count: visibleTeams.filter((team) => team.type === "SALES").length,
            },
            {
              id: "PURCHASE",
              label: "Purchase",
              count: visibleTeams.filter((team) => team.type === "PURCHASE").length,
            },
          ]}
          value={tab}
          onChange={(value) => setTab(value as "ALL" | TeamType)}
        />
        <p className="text-xs text-muted">
          {filtered.length} team{filtered.length === 1 ? "" : "s"} shown
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {isError ? (
          <p role="alert" className="col-span-full text-sm text-danger-700">
            Could not load teams.
          </p>
        ) : null}
        {isLoading ? (
          <p className="col-span-full py-8 text-center text-sm text-muted">Loading teams…</p>
        ) : null}
        {filtered.map((team) => {
          const leader = users.find((user) => user.id === team.leaderId);
          const stats = teamOpenStats(emails, tasks, team.id);
          return (
            <Link
              key={team.id}
              href={`/workspace/crm/teams/${team.id}`}
              className="group flex flex-col rounded-xl border border-line bg-surface p-5 shadow-card transition-colors hover:border-brand-200"
            >
              <div className="flex items-start justify-between gap-2">
                <Badge tone={team.type === "SALES" ? "brand" : "info"}>
                  {team.type.toLowerCase()}
                </Badge>
                <Badge tone={team.active ? "success" : "neutral"} dot>
                  {team.active ? "active" : "inactive"}
                </Badge>
              </div>
              <h2 className="mt-3 text-base font-semibold text-ink group-hover:text-brand-700">
                {team.name}
              </h2>
              <div className="mt-3 flex items-center gap-2">
                <Avatar name={leader?.name ?? "No leader"} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{leader?.name ?? "No leader"}</p>
                  <p className="text-[11px] text-muted">Team leader</p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1.5">
                {team.memberIds.slice(0, 4).map((memberId) => {
                  const member = users.find((user) => user.id === memberId);
                  return <Avatar key={memberId} name={member?.name ?? "Member"} size="xs" />;
                })}
                {team.memberIds.length === 0 ? (
                  <span className="text-xs text-muted">No members yet</span>
                ) : (
                  <span className="ml-1 text-xs text-muted">
                    {team.memberIds.length} member{team.memberIds.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 text-xs">
                <div>
                  <dt className="text-muted">Open emails</dt>
                  <dd className="font-semibold text-ink">{stats.openEmails}</dd>
                </div>
                <div>
                  <dt className="text-muted">Open tasks</dt>
                  <dd className="font-semibold text-ink">{stats.openTasks}</dd>
                </div>
              </dl>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-brand-600">
                Open team
              </span>
            </Link>
          );
        })}
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-line bg-surface/60 p-10 text-center">
            <UsersRound className="mx-auto size-6 text-muted" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-ink">No teams in this view</p>
            <p className="mt-1 text-xs text-muted">
              {canManage ? "Create a team to get started." : "Ask an admin to add you to a team."}
            </p>
          </div>
        ) : null}
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create team"
        description="Choose a type and a leader. Members are added from the team detail screen."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-team-form"
              loading={creating}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Create team
            </Button>
          </>
        }
      >
        <form
          id="create-team-form"
          onSubmit={form.handleSubmit(createTeam)}
          className="space-y-4"
          noValidate
        >
          <Input
            label="Team name"
            placeholder="Sales – Nordics"
            error={form.formState.errors.name?.message}
            {...form.register("name")}
          />
          <Select
            label="Type"
            options={[
              { value: "SALES", label: "Sales" },
              { value: "PURCHASE", label: "Purchase" },
            ]}
            error={form.formState.errors.type?.message}
            {...form.register("type")}
          />
          <Select
            label="Team leader"
            placeholder="Choose a leader"
            options={leaders.map((user) => ({
              value: user.id,
              label: `${user.name} · ${teams.find((team) => team.id === user.teamId)?.name ?? "No team"}`,
            }))}
            error={form.formState.errors.leaderId?.message}
            {...form.register("leaderId")}
          />
          <div className="rounded-xl border border-line bg-subtle/60 p-3 text-xs text-muted">
            The leader can view the team, assign emails within it and create tasks. Admins keep the
            ability to add or remove members.
          </div>
        </form>
      </Modal>

      <p className="flex items-center gap-2 px-1 text-xs text-muted">
        <CheckCircle2 className="size-3.5 text-success-600" aria-hidden="true" />
        <Mail className="size-3.5" aria-hidden="true" />
        Team metrics are calculated from CRM email and task records.
      </p>
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
