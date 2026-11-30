import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Shell } from "@/components/Shell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard");
  const { data: orgs } = await supabase
    .from("org_members")
    .select("org_id, role, organizations(name, plan)")
    .eq("user_id", user.id);

  const workspaces = (orgs ?? []).map((o) => {
    const org = o.organizations as unknown as { name: string; plan: string } | null;
    return { id: o.org_id as string, role: o.role as string, name: org?.name ?? "Workspace", plan: org?.plan ?? "free" };
  });

  return (
    <Shell email={user.email ?? ""} workspaces={workspaces} guest={user.is_anonymous ?? false}>
      {children}
    </Shell>
  );
}
