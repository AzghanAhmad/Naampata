"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Field, Input, Select, Skeleton, toast } from "@/components/ui";
import { businessService, type OwnerListing } from "@/services/business.service";
import { errorMessage, fieldErrors } from "@/lib/api-client";

type Role = "MANAGER" | "STAFF";

/** The people who help run the business. Everyone on the team can see it; only the owner can change it (the API enforces this). */
export function TeamCard({ l }: { l: OwnerListing }) {
  const qc = useQueryClient();
  const isOwner = l.myRole === "OWNER";
  const key = ["business", "members", l.id] as const;
  const members = useQuery({ queryKey: key, queryFn: () => businessService.members(l.id) });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("STAFF");
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const add = useMutation({
    mutationFn: () => businessService.addMember(l.id, email.trim(), role),
    onSuccess: () => { toast.success("Added to your team"); setEmail(""); void refresh(); },
    onError: (e) => toast.error("Couldn't add", errorMessage(e)),
  });
  const change = useMutation({
    mutationFn: (v: { id: string; role: Role }) => businessService.setMemberRole(l.id, v.id, v.role),
    onSuccess: () => { toast.success("Role changed"); void refresh(); },
    onError: (e) => toast.error("Couldn't change the role", errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => businessService.removeMember(l.id, id),
    onSuccess: () => { toast.success("Removed from your team"); void refresh(); },
    onError: (e) => toast.error("Couldn't remove", errorMessage(e)),
  });
  const emailError = add.isError ? fieldErrors(add.error).email : undefined;

  return (
    <Card>
      <CardHeader title="Team" description="People with a NAAMPATA account who help run this business. Managers can edit the profile and reply to reviews; staff can post offers and events." />
      <CardBody className="space-y-4">
        {members.isLoading ? (
          <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        ) : members.isError ? (
          <ErrorState onRetry={() => members.refetch()} />
        ) : (members.data ?? []).length === 0 ? (
          <EmptyState title="No team yet" description="Add someone by their account email." />
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {members.data!.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{m.user?.displayName ?? m.user?.email ?? "Member"}</p>
                  {m.user?.email && <p className="truncate text-caption">{m.user.email}</p>}
                </div>
                {m.role === "OWNER" || !isOwner ? (
                  <Badge tone={m.role === "OWNER" ? "navy" : "neutral"}>{m.role === "OWNER" ? "Owner" : m.role === "MANAGER" ? "Manager" : "Staff"}</Badge>
                ) : (
                  <div className="flex items-center gap-2">
                    <Select aria-label={`Role of ${m.user?.displayName ?? "member"}`} className="w-32" value={m.role} disabled={change.isPending} onChange={(e) => change.mutate({ id: m.id, role: e.target.value as Role })}>
                      <option value="MANAGER">Manager</option>
                      <option value="STAFF">Staff</option>
                    </Select>
                    <Button size="sm" variant="ghost" loading={remove.isPending && remove.variables === m.id} onClick={() => remove.mutate(m.id)}>Remove</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {isOwner && (
          <form className="grid gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (email.trim()) add.mutate(); }}>
            <Field label="Account email" htmlFor="team-email" error={emailError}>
              <Input id="team-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Role" htmlFor="team-role">
              <Select id="team-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                <option value="STAFF">Staff</option>
                <option value="MANAGER">Manager</option>
              </Select>
            </Field>
            <Button type="submit" loading={add.isPending} disabled={!email.trim() || add.isPending}>Add</Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}
