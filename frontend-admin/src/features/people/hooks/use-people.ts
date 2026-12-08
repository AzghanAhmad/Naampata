"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminService, type AdminPersonAction } from "@/services/admin.service";
import { rolesService } from "@/services/roles.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { AddAdminInput } from "@/types/admin";
import type { Role, RoleInput } from "@/types/role";

export const useAdmins = () => useQuery({ queryKey: ["admins"], queryFn: () => adminService.list() });
export const useRoles = () => useQuery({ queryKey: ["roles"], queryFn: () => rolesService.list() });
export const useRole = (id: string) => useQuery({ queryKey: ["roles", id], queryFn: () => rolesService.get(id) });
/** The master permission list the roles screen offers (GET /permissions). */
export const usePermissionCatalogue = () => useQuery({ queryKey: ["permissions"], queryFn: () => rolesService.catalogue(), staleTime: 10 * 60_000 });

function useAdminMutation<V>(fn: (v: V) => Promise<unknown>, success: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admins"] });
      qc.invalidateQueries({ queryKey: ["roles"] });
      qc.invalidateQueries({ queryKey: ["panel-usage"] });
      toast.success(success);
      onDone?.();
    },
    onError: (e) => toast.error("Refused", errorMessage(e)),
  });
}

export const useAddAdmin = (onDone?: () => void) =>
  useAdminMutation((v: AddAdminInput) => adminService.add(v), "Invitation sent. The link is valid for 24 hours.", onDone);
export const useChangeRoles = (onDone?: () => void) =>
  useAdminMutation((v: { id: string; roleIds: string[]; reason: string }) => adminService.changeRoles(v.id, v.roleIds, v.reason), "Roles changed. Their sessions have ended.", onDone);
export const useAdminAction = (onDone?: () => void) =>
  useAdminMutation((v: { id: string; action: AdminPersonAction; reason: string }) => adminService.act(v.id, v.action, v.reason), "Done and logged.", onDone);

export const useCreateRole = (onDone?: () => void) => useAdminMutation((v: RoleInput & { reason: string }) => rolesService.create(v, v.reason), "Role created.", onDone);
export const useUpdateRole = (onDone?: () => void) =>
  useAdminMutation((v: { id: string; input: RoleInput; current: Role; reason: string }) => rolesService.update(v.id, v.input, v.current, v.reason), "Role saved. Holders' sessions have ended.", onDone);
export const useRetireRole = (onDone?: () => void) => useAdminMutation((v: { id: string; reason: string }) => rolesService.retire(v.id, v.reason), "Role retired.", onDone);
