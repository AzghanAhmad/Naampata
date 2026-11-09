"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardBody, CardSkeleton, ButtonLink, EmptyState, ErrorState } from "@/components/ui";
import { useAuthStore } from "@/stores/auth.store";
import type { ListingDraft, OwnerListing, SubmitResult } from "@/services/business.service";
import { useCategories, useCountries, useDraft, useSaveDraft, useSubmitDraft } from "../hooks/use-business";
import { needsPin } from "../lib/listing-helpers";
import { BasicsForm, OperateForm } from "../editor/basics-forms";
import { CategoryForm } from "../editor/category-form";
import { AddressForm, ServiceAreaForm } from "../editor/location-forms";
import { ContactForm } from "../editor/contact-form";
import { PinSection } from "../editor/pin-section";
import * as M from "../editor/mappers";
import { AfterPublish } from "./after-publish";
import { LegalStep, WizardActions, WizardProgress } from "./wizard-parts";

type Draft = Partial<OwnerListing>;
type StepKey = "basics" | "operate" | "category" | "address" | "pin" | "service" | "contact" | "legal";
const TITLES: Record<StepKey, string> = {
  basics: "Business name & tagline", operate: "Where does your business operate?", category: "Category", address: "Business address",
  pin: "Map pin", service: "Service area", contact: "Contact details", legal: "Legal consent",
};

/**
 * BL Part 1: 8 screens for a physical location, 7 otherwise (BL 3.3); every step required, no Skip (BL 3.2.3).
 * Each step is saved to the shared Draft (BL 3.5). Optional questions come only after publishing (BL 3.4).
 */
function Wizard({ initial, onPublished }: { initial: ListingDraft | null; onPublished: (r: SubmitResult) => void }) {
  const [draft, setDraft] = useState<Draft>(() => (initial ?? {}) as Draft);
  const steps = useMemo<StepKey[]>(() => {
    const all: StepKey[] = ["basics", "operate", "category", "address", "pin", "service", "contact", "legal"];
    return needsPin(draft.operatingModes) ? all : all.filter((s) => s !== "pin");
  }, [draft.operatingModes]);
  const [index, setIndex] = useState(() => Math.min(initial?.step ?? 0, 7));
  const save = useSaveDraft();
  const submit = useSubmitDraft();
  const cats = useCategories();
  const countries = useCountries();
  const safeIndex = Math.min(index, steps.length - 1);
  const key = steps[safeIndex];
  const back = safeIndex > 0 ? () => setIndex(safeIndex - 1) : undefined;
  const actions = <WizardActions onBack={back} busy={save.isPending} />;
  const countryName = (code: string) => countries.data?.find((c) => c.code === code)?.name ?? code;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [safeIndex]);

  function next(patch: Draft) {
    const merged = { ...draft, ...patch };
    setDraft(merged);
    save.mutate({ ...(merged as ListingDraft), step: safeIndex + 1 }, { onSuccess: () => setIndex(safeIndex + 1) });
  }

  const ownCityId = draft.address?.cityId ?? "";
  // BL 4.6.4: the picker defaults to the business's own city, so Step 6 is one tap.
  const serviceDefaults = draft.serviceArea ? M.toServiceArea(draft) : { ...M.toServiceArea(draft), kind: "CITY" as const };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-4">
      <div>
        <h1 className="text-page-title">List your business</h1>
        <p className="mt-1 text-meta">Every step here is required. Your progress is saved after every step, on the web and in the app.</p>
      </div>
      <WizardProgress steps={steps.map((s) => TITLES[s])} current={safeIndex} />
      <Card>
        <CardBody className="space-y-4">
          <h2 className="text-section-title">{TITLES[key]}</h2>
          {key === "basics" && <BasicsForm defaults={M.toBasics(draft)} actions={actions} onSubmit={(v) => next(M.fromBasics(v))} />}
          {key === "operate" && (
            <OperateForm
              defaults={{ operatingModes: draft.operatingModes ?? [] }}
              actions={actions}
              // BL 4.2.4: Step 2 pre-fills the Step 6 declaration, so the business confirms rather than answers again.
              onSubmit={(v) => next({ operatingModes: v.operatingModes, deliveryLabel: M.deliveryLabelFor(v.operatingModes), serviceDeclaration: draft.serviceDeclaration?.length ? draft.serviceDeclaration : M.declarationFromModes(v.operatingModes) })}
            />
          )}
          {key === "category" && <CategoryForm isPaid={false} defaults={M.toCategory(draft)} actions={actions} onSubmit={(v) => next(M.fromCategory(v, cats.data ?? []))} />}
          {key === "address" && <AddressForm modes={draft.operatingModes ?? []} defaults={M.toAddress(draft)} actions={actions} onSubmit={(v) => next(M.fromAddress(v, draft))} />}
          {key === "pin" && (
            <div className="space-y-3">
              <p className="text-meta">Customers are invited to come to you, so they need to know where. Drag the pin onto your exact shop, then zoom in close.</p>
              <PinSection
                address={draft.address ?? {}}
                saving={save.isPending}
                onSave={(pin, city) => draft.address && next({ address: city ? { ...draft.address, pin, cityId: city.id, cityName: city.name, area: undefined } : { ...draft.address, pin } })}
                // BL 4.5.14: when the map fails, the step is skipped and the listing still goes live.
                onSkip={() => next({})}
              />
              <WizardActions onBack={back} busy={save.isPending} hideNext />
            </div>
          )}
          {key === "service" && <ServiceAreaForm ownCityId={ownCityId} defaults={serviceDefaults} actions={actions} onSubmit={(v) => next(M.fromServiceArea(v, ownCityId, countryName))} />}
          {key === "contact" && <ContactForm requireVerified isPaid={false} countryCode={draft.address?.countryCode} defaults={M.toContact(draft)} actions={actions} onSubmit={(v) => next(M.fromContact(v))} />}
          {key === "legal" && (
            <LegalStep
              onBack={() => setIndex(safeIndex - 1)}
              busy={submit.isPending}
              onSubmit={(consents) => submit.mutate(consents, { onSuccess: onPublished })}
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}

export function ListingWizard() {
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const q = useDraft();
  // Held here because publishing switches the account to BUSINESS_OWNER while Part 2 is still being offered.
  const [result, setResult] = useState<SubmitResult | null>(null);
  if (result) return <AfterPublish result={result} />;
  if (role === "BUSINESS_OWNER")
    return <EmptyState title="You already have a listing" description="Each account holds one listing. To list another branch or city, create a new account." action={<ButtonLink href="/account/business/dashboard">Go to your dashboard</ButtonLink>} />;
  // TODO(spec): BL 3.2.2 / Rulebook 10.3.1 — the verify-email route is owned by the Accounts engineer.
  if (user && !user.emailVerified)
    return <EmptyState title="Verify your email first" description="Only accounts with a verified email can list a business." action={<ButtonLink href="/account/profile">Go to your profile</ButtonLink>} />;
  if (q.isPending) return <CardSkeleton lines={6} />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  return <Wizard initial={q.data} onPublished={setResult} />;
}
