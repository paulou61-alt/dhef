import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { ALL_VIEW_PERMISSIONS, normalizeViewPermissions, type ViewPermission } from "@/lib/permissions";

export type AppRole = "owner" | "vendedor" | "cobrador";

export interface AccessContext {
  userId: string;
  ownerId: string;
  role: AppRole;
  collaboratorId: string | null;
  name: string | null;
  /** E-mail do login (usado para liberar o painel do sistema). */
  email: string | null;
  viewPermissions: ViewPermission[];
}

/**
 * Quem está usando o app. Guardado durante a requisição: o layout e a página
 * pedem a mesma informação, e cada pedido era uma ida ao Supabase.
 */
export const getAccessContext = cache(loadAccessContext);

async function loadAccessContext(): Promise<AccessContext | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: collaborator } = await supabase
    .from("collaborators")
    .select("id, owner_id, name, role, is_active, view_permissions")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (collaborator) {
    if (!collaborator.is_active) return null;
    const role = collaborator.role as "vendedor" | "cobrador";
    return {
      userId: user.id,
      ownerId: collaborator.owner_id,
      role,
      collaboratorId: collaborator.id,
      name: collaborator.name,
      email: user.email ?? null,
      viewPermissions: normalizeViewPermissions(role, collaborator.view_permissions as string[] | null),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  return {
    userId: user.id,
    ownerId: user.id,
    role: "owner",
    collaboratorId: null,
    name: profile?.full_name ?? user.email ?? null,
    email: user.email ?? null,
    viewPermissions: ALL_VIEW_PERMISSIONS,
  };
}
