"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminService, type AdminPersonAction } from "@/services/admin.service";
import { rolesService } from "@/services/roles.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { AddAdminInput } from "@/types/admin";
import type { RoleInput } from "@/types/role";

export const useAdmins = () => useQuery({ queryKey: ["admins"], queryFn: adminService.list });
export const useRoles = () => useQuery({ queryKey: ["roles"], queryFn: rolesService.list });
export const useRole = (id: string) => useQuery({ queryKey: ["roles", id], queryFn: () => rolesService.get(id) });

function useAdminMutation<V>(fn: (v: V) => Promise<unknown>, success: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admins"] });
      qc.invalidateQueries({ queryKey: ["roles"] });
      toast.success(success);
      onDone?.();
    },
    onError: (e) => toast.error("Refused", errorMessage(e)),
  });
}

export const useAddAdmin = (onDone?: () => void) =>
  useAdminMutation((v: AddAdminInput) => adminService.add(v), "Invitation sent. The link is valid for 24 hours.", onDone);
export const useChangeRoles = (onDone?: () => void) =>
  useAdminMutation((v: { id: string; roleIds: string[] }) => adminService.changeRoles(v.id, v.roleIds), "Roles changed. Their sessions have ended.", onDone);
export const useAdminAction = (onDone?: () => void) =>
  useAdminMutation((v: { id: string; action: AdminPersonAction }) => adminService.act(v.id, v.action), "Done and logged.", onDone);

export const useCreateRole = (onDone?: () => void) => useAdminMutation((v: RoleInput) => rolesService.create(v), "Role created.", onDone);
export const useUpdateRole = (onDone?: () => void) =>
  useAdminMutation((v: { id: string; input: RoleInput }) => rolesService.update(v.id, v.input), "Role saved. Holders' sessions have ended.", onDone);
export const useSetRoleState = (onDone?: () => void) =>
  useAdminMutation((v: { id: string; state: "active" | "retired" }) => rolesService.setState(v.id, v.state), "Role state changed.", onDone);
