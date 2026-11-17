"use client";

import Link from "next/link";
import { create } from "zustand";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Modal, Notice, toast } from "@/components/ui";
import { userService } from "@/services/user.service";
import { useAuthStore } from "@/stores/auth.store";
import { errorMessage } from "@/lib/api-client";
import { SAFETY } from "@/constants/policy";

interface GateState {
  /** The action the person started; runs only after Agree is saved and the name passes. */
  pending: (() => void) | null;
  ask: (fn: () => void) => void;
  close: () => void;
}
const useGateStore = create<GateState>((set) => ({ pending: null, ask: (pending) => set({ pending }), close: () => set({ pending: null }) }));

/**
 * AL 3.13: once-per-account agreement before anything goes to an outside AI check (first post, edit or
 * photo pick, chat photos included). `requireAgreement(fn)` runs `fn` now when already agreed to the
 * current wording version, otherwise opens <SafetyAgreementGate/> and runs it after Agree.
 */
export function useSafetyAgreement() {
  const user = useAuthStore((s) => s.user);
  const status = useQuery({ queryKey: ["safety-agreement"], queryFn: userService.safetyAgreement, enabled: !!user });
  const ask = useGateStore((s) => s.ask);
  const agreed = !!status.data && status.data.agreedVersion === status.data.currentVersion;
  return {
    agreed,
    loading: status.isLoading,
    requireAgreement(fn: () => void) {
      if (agreed) fn();
      else ask(fn);
    },
  };
}

/** Mount once inside the signed-in layout. The website is signed out and never shows this (AL 3.13.1). */
export function SafetyAgreementGate() {
  const qc = useQueryClient();
  const { pending, close } = useGateStore();
  const agree = useMutation({
    mutationFn: userService.agreeSafety,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["safety-agreement"] });
      const run = pending;
      close();
      if (!r.nameOk) {
        // A21: the agreement is stored, the started action waits. No penalty, no report.
        toast.error(SAFETY.nameNotAllowed);
        return;
      }
      run?.();
    },
  });
  // AL 3.13.3: offline keeps the screen open; Not now sends nothing and keeps the form (item 4).
  const offline = agree.isError;
  return (
    <Modal
      open={!!pending}
      onClose={() => { agree.reset(); close(); }}
      title={SAFETY.title}
      footer={
        <>
          <Button variant="outline" disabled={agree.isPending} onClick={() => { agree.reset(); close(); }}>Not now</Button>
          <Button loading={agree.isPending} onClick={() => agree.mutate()}>Agree</Button>
        </>
      }
    >
      {offline && <Notice tone="danger" className="mb-3">{errorMessage(agree.error) || SAFETY.noConnection}</Notice>}
      <p className="text-body">
        Before anything you post is shown, outside AI safety services check it. Our{" "}
        <Link href="/privacy" target="_blank" className="font-medium text-brand-600 underline">Privacy Policy</Link> names them.
      </p>
    </Modal>
  );
}

/** A picked FileList empties when the input resets, so keep a copy while the agreement screen is open. */
export function copyFiles(list: FileList | null): FileList | null {
  if (!list) return null;
  const dt = new DataTransfer();
  Array.from(list).forEach((f) => dt.items.add(f));
  return dt.files;
}
