"use client";

import { useState } from "react";
import { CheckCircle2, Clock, MapPin } from "lucide-react";
import { Button, ButtonLink, Card, CardBody } from "@/components/ui";
import { businessService, type SubmitResult } from "@/services/business.service";
import { useListingAction, useSaveListing } from "../hooks/use-business";
import { ProductsForm } from "../editor/content-forms";

/** BL 4.4.15 / Rulebook 4.4.14.4: "Are you in [area]?" — Yes or Pick another. Never filled in by the system. */
export function AreaQuestion({ question, onDone, notNow }: { question: { nearest: string; others: string[] }; onDone: () => void; notNow?: boolean }) {
  const [picking, setPicking] = useState(false);
  const answer = useListingAction<string | null>((id, area) => businessService.answerAreaQuestion(id, area));
  const choose = (area: string | null) => answer.mutate(area, { onSuccess: onDone });
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-card-title"><MapPin className="h-5 w-5 text-brand-500" aria-hidden />Are you in {question.nearest}?</p>
      {!picking ? (
        <div className="flex flex-wrap gap-2">
          <Button loading={answer.isPending} onClick={() => choose(question.nearest)}>Yes</Button>
          <Button variant="outline" onClick={() => setPicking(true)}>Pick another</Button>
          {notNow && <Button variant="ghost" onClick={() => choose(null)}>Not now</Button>}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {[question.nearest, ...question.others].map((a) => (
              <Button key={a} size="sm" variant="outline" loading={answer.isPending && answer.variables === a} onClick={() => choose(a)}>{a}</Button>
            ))}
          </div>
          <Button size="sm" variant="ghost" onClick={onDone}>None of these</Button>
        </div>
      )}
    </div>
  );
}

/**
 * After submit: the area question first when it applies, then Step 9 as the first optional step,
 * with "Skip for now" (BL 4.13.2). Part 2 can always be finished later from the dashboard (BL 3.2.6).
 */
export function AfterPublish({ result }: { result: SubmitResult }) {
  const [stage, setStage] = useState<"area" | "products" | "done">(result.areaQuestion ? "area" : "products");
  const save = useSaveListing();
  const pending = result.state === "PENDING";
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-card">
        <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${pending ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-success"}`}>
          {pending ? <Clock className="h-7 w-7" aria-hidden /> : <CheckCircle2 className="h-7 w-7" aria-hidden />}
        </span>
        {/* BL 13.21: while the check cannot run, the business is told it is being checked, never that it failed. */}
        <h1 className="mt-4 text-page-title">{pending ? "Your listing is waiting for review" : "Your listing is live"}</h1>
        <p className="mt-2 text-meta">{pending ? "It goes live once our team has reviewed and approved it. You can keep improving your profile meanwhile." : "Customers can find you now. Everything below is optional."}</p>
      </div>
      <Card>
        <CardBody className="space-y-4">
          {stage === "area" && result.areaQuestion && <AreaQuestion question={result.areaQuestion} onDone={() => setStage("products")} />}
          {stage === "products" && (
            <>
              <div>
                <h2 className="text-section-title">What products do you sell?</h2>
                <p className="text-meta">What you sell</p>
              </div>
              <ProductsForm defaults={[]} busy={save.isPending} onSave={(products) => save.mutate({ products }, { onSuccess: () => setStage("done") })} />
              <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setStage("done")}>Skip for now</button>
            </>
          )}
          {stage === "done" && (
            <div className="space-y-3 text-center">
              <h2 className="text-section-title">Improve your profile</h2>
              <p className="text-meta">Add hours, a description, photos and more. Each step is optional and you can come back any time.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <ButtonLink href="/account/business/listing/edit#hours">Continue with business hours</ButtonLink>
                <ButtonLink href="/account/business/dashboard" variant="outline">Go to your dashboard</ButtonLink>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
