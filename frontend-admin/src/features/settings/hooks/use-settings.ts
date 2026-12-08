"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsService, type SettingsFilters } from "@/services/settings.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { ListId } from "@/types/setting";

/** Settings from the API, filtered and sorted there. */
export const useSettings = (filters: SettingsFilters = {}) =>
  useQuery({ queryKey: ["settings", "list", filters], queryFn: () => settingsService.list(filters), placeholderData: keepPreviousData });
/** One setting with its version history, for the restore drawer. */
export const useSettingDetail = (key: string) => useQuery({ queryKey: ["settings", "detail", key], queryFn: () => settingsService.get(key), refetchInterval: false });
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

/** Asks the API what a change would do and whether the value is acceptable; saves nothing. */
export function usePreviewSetting() {
  return useMutation({ mutationFn: (v: { key: string; value: number | string[] | boolean }) => settingsService.preview(v.key, v.value) });
}

export const useUpdateSetting = (onDone?: () => void) =>
  useInvalidating(
    (v: { key: string; value: number | string[] | boolean }) => settingsService.update(v.key, v.value),
    ["settings", "support"],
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
  useInvalidating((v: { value: string; reason: string }) => settingsService.addListEntry(id, v.value, v.reason), ["lists"], () => "Entry added", onDone);

export const useRemoveListEntry = (id: ListId, onDone?: () => void) =>
  useInvalidating((v: { entryId: string; reason: string }) => settingsService.removeListEntry(id, v.entryId, v.reason), ["lists"], () => "Entry removed", onDone);

export const useUpdateTemplate = (onDone?: () => void) =>
  useInvalidating((v: { id: string; subject: string; body: string }) => settingsService.updateTemplate(v.id, v.subject, v.body), ["templates"], (t) => `${t.name} saved`, onDone);

export const usePublishLegal = (onDone?: () => void) =>
  useInvalidating((v: { id: string; change: "material" | "small"; body: string; reason: string }) => settingsService.publishLegal(v.id, v.change, v.body, v.reason), ["legal-pages"], (p) => `${p.title} version ${p.version} published`, onDone);

export const useRenameListEntry = (id: ListId, onDone?: () => void) =>
  useInvalidating((v: { entryId: string; value: string; reason: string }) => settingsService.renameListEntry(id, v.entryId, v.value, v.reason), ["lists"], () => "Entry renamed", onDone);

export const useUpdateReasonList = (onDone?: () => void) =>
  useInvalidating((v: { id: string; reasons: string[] }) => settingsService.updateReasonList(v.id, v.reasons), ["reason-lists"], (l) => `${l.label} reasons saved`, onDone);
