import type { ReactNode } from "react";
import { WebsiteWorkspace } from "@/features/cms/website-workspace";

export default async function WebsiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <WebsiteWorkspace id={id}>{children}</WebsiteWorkspace>;
}
