"use client";

import { UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { can } from "@/lib/permissions";
import { useGetTeamsQuery, useGetUsersQuery } from "@/store/api";
import type { Me } from "@/types/api";

export interface AssignTarget {
  teamId?: string;
  assigneeId?: string;
  label: string;
}

export interface AssignEmailModalProps {
  open: boolean;
  onClose: () => void;
  onAssign: (target: AssignTarget) => void;
  me: Me;
  count: number;
  loading?: boolean;
}

export function AssignEmailModal({
  open,
  onClose,
  onAssign,
  me,
  count,
  loading = false,
}: AssignEmailModalProps) {
  const [value, setValue] = useState("");
  const { data: teams = [] } = useGetTeamsQuery();
  const { data: users = [] } = useGetUsersQuery({ module: "CRM" });

  useEffect(() => {
    if (open) setValue("");
  }, [open]);

  const isAdmin = can(me, "crm.teams.manage");
  const availableUsers = users.filter((user) => {
    if (user.status !== "ACTIVE") return false;
    if (!user.modules.includes("CRM")) return false;
    if (isAdmin) return true;
    return user.teamId === me.teamId;
  });
  const availableTeams = teams.filter((team) => team.active && (isAdmin || team.id === me.teamId));
  const options = [
    ...availableUsers.map((user) => ({
      value: `user:${user.id}`,
      label: `${user.name} · ${teams.find((team) => team.id === user.teamId)?.name ?? "No team"}`,
    })),
    ...(isAdmin
      ? availableTeams.map((team) => ({
          value: `team:${team.id}`,
          label: `Team · ${team.name} (leader: ${users.find((user) => user.id === team.leaderId)?.name ?? "—"})`,
        }))
      : []),
  ];

  function submit() {
    if (!value) return;
    const [kind, id] = value.split(":");
    if (kind === "team") {
      const team = teams.find((item) => item.id === id);
      onAssign({ teamId: id, assigneeId: undefined, label: team?.name ?? "Team" });
    } else {
      const user = users.find((item) => item.id === id);
      // Only CRM admins may send teamId; team leaders assign within their own team.
      onAssign({
        assigneeId: id,
        teamId: isAdmin ? user?.teamId : undefined,
        label: user?.name ?? "Member",
      });
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={count > 1 ? `Assign ${count} emails` : "Assign email"}
      description="Choose a team member, or hand the whole team a queue."
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={!value}
            loading={loading}
            icon={<UserPlus className="size-4" aria-hidden="true" />}
          >
            Assign
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Select
          label="Assign to"
          placeholder="Choose a person or team"
          options={options}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <p className="text-xs text-muted">
          {isAdmin
            ? "Admins can assign to any active team or to a team leader's queue."
            : "As a team leader you can assign within your own team."}{" "}
          The backend re-checks scope on every request.
        </p>
      </div>
    </Modal>
  );
}
