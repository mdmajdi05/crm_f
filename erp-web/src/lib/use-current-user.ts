"use client";

import { useGetCurrentUserQuery } from "@/store/api";
import type { Me } from "@/types/api";

export interface CurrentUser {
  me: Me;
  label: string;
}

const EMPTY_USER: Me = {
  id: "",
  name: "",
  email: "",
  role: "MEMBER",
  modules: [],
  permissions: [],
};

export function useCurrentUser(): CurrentUser {
  const { data } = useGetCurrentUserQuery();
  const me = data ?? EMPTY_USER;
  const label =
    me.role === "SUPER_ADMIN"
      ? "Super-admin"
      : me.role === "DEVELOPER"
        ? "Developer"
        : me.role === "TEAM_LEADER"
          ? "Team leader"
          : me.role === "MEMBER"
            ? "Member"
            : `${me.modules[0] ?? "User"} admin`;

  return { me, label };
}
