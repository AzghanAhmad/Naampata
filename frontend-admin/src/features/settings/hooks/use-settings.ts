"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsService } from "@/services/settings.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { ListId } from "@/types/setting";

export const useSettings = () => useQuery({ queryKey: ["settings"], queryFn: settingsService.list });
export const useLists = () => useQuery({ queryKey: ["lists"], queryFn: settingsService.lists });
export const useList = (id: ListId) => useQuery({ queryKey: ["lists", id], queryFn: () => settingsService.getList(id) });
export const useTemplates = () => useQuery({ queryKey: ["templates"], queryFn: settingsService.templates });
export const useLegalPages = () => useQuery({ queryKey: ["legal-pages"], queryFn: settingsService.legalPages });
export const useReasonListsQuery = () => useQuery({ queryKey: ["reason-lists"], queryFn: settingsService.reasonLists, refetchInterval: false });

function useInvalidating<V, R>(fn: (v: V) => Promise<R>, keys: string[], success: (r: R) => string, onDone?: (r: R) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success(success(r));
      onDone?.(r);
    },
    onError: (e) => toast.error("Not saved", errorMessage(e)),
  });
}

export const useUpdateSetting = (onDone?: () => void) =>
  useInvalidating(
    (v: { key: string; value: string; confirmedLarge: boolean }) => settingsService.update(v.key, v.value, v.confirmedLarge),
    ["settings", "affiliates", "support"],
    (s) => `${s.key} saved as version ${s.version}`,
    onDone,
  );

export const useRestoreSetting = (onDone?: () => void) =>
  useInvalidating(
    (v: { key: string; version: number }) => settingsService.restore(v.key, v.version),
    ["settings"],
    (s) => `Restored as new version ${s.version}`,
    onDone,
  );

export const useAddListEntry = (id: ListId, onDone?: () => void) =>
  useInvalidating((value: string) => settingsService.addListEntry(id, value), ["lists"], () => "Entry added", onDone);

export const useRemoveListEntry = (id: ListId, onDone?: () => void) =>
  useInvalidating((entryId: string) => settingsService.removeListEntry(id, entryId), ["lists"], () => "Entry removed", onDone);

export const useUpdateTemplate = (onDone?: () => void) =>
  useInvalidating((v: { id: string; subject: string; body: string }) => settingsService.updateTemplate(v.id, v.subject, v.body), ["templates"], (t) => `${t.name} saved`, onDone);

export const usePublishLegal = (onDone?: () => void) =>
  useInvalidating((v: { id: string; change: "material" | "small"; body: string }) => settingsService.publishLegal(v.id, v.change, v.body), ["legal-pages"], (p) => `${p.title} version ${p.version} published`, onDone);

export const useRenameListEntry = (id: ListId, onDone?: () => void) =>
  useInvalidating((v: { entryId: string; value: string }) => settingsService.renameListEntry(id, v.entryId, v.value), ["lists"], () => "Entry renamed", onDone);

export const useUpdateReasonList = (onDone?: () => void) =>
  useInvalidating((v: { id: string; reasons: string[] }) => settingsService.updateReasonList(v.id, v.reasons), ["reason-lists"], (l) => `${l.label} reasons saved`, onDone);
