"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Button, Card, EmptyState, ErrorState, Field, Modal, Select, TableSkeleton, Textarea, toast, type BadgeTone } from "@/components/ui";
import { userService } from "@/services/user.service";
import { errorMessage } from "@/lib/api-client";
import { useCanPost } from "@/features/account/use-can-post";
import type { MyReview, ReviewState } from "@/types/engagement";

const STATE: Record<ReviewState, { label: string; tone: BadgeTone }> = {
  CHECKING: { label: "Checking", tone: "warning" },
  PUBLISHED: { label: "Published", tone: "success" },
  REMOVED: { label: "Removed", tone: "danger" },
  DELETED: { label: "Deleted", tone: "neutral" },
};

/** RV 3.3: edit within 24 hours of posting, delete any time. The API enforces the window as well. */
export default function MyReviewsPage() {
  const qc = useQueryClient();
  const { canPost } = useCanPost();
  const list = useQuery({ queryKey: ["my-reviews"], queryFn: userService.listMyReviews });
  const [editing, setEditing] = useState<MyReview | null>(null);
  const [stars, setStars] = useState("5");
  const [text, setText] = useState("");
  const done = () => qc.invalidateQueries({ queryKey: ["my-reviews"] });
  const save = useMutation({
    mutationFn: () => userService.editReview(editing!.id, { stars: Number(stars), text }),
    onSuccess: () => { toast.success("Review updated"); setEditing(null); void done(); },
    onError: (e) => toast.error("Couldn't save", errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => userService.deleteReview(id),
    onSuccess: () => { toast.success("Review deleted"); void done(); },
    onError: (e) => toast.error("Couldn't delete", errorMessage(e)),
  });

  return (
    <>
      <PageHeader title="My reviews" />
      <Card className="overflow-hidden">
        {list.isLoading ? <TableSkeleton rows={3} cols={2} /> : list.isError ? <ErrorState onRetry={() => list.refetch()} /> : !list.data?.length ? (
          <EmptyState title="No reviews yet" description="Reviews you write appear here. Open a business and choose Write a review." />
        ) : (
          <ul className="divide-y divide-line">
            {list.data.map((r) => {
              const editable = r.state !== "REMOVED" && Date.now() <= Date.parse(r.editableUntil);
              return (
                <li key={r.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{r.businessName} <Badge tone={STATE[r.state].tone}>{STATE[r.state].label}</Badge></p>
                    <p className="text-caption">{"★".repeat(r.stars)}{"☆".repeat(5 - r.stars)} · {new Date(r.createdAt).toLocaleDateString()}</p>
                    <p className="mt-1 text-sm">{r.text}</p>
                    {!editable && r.state !== "REMOVED" && <p className="text-caption">Editing is open for 24 hours after posting.</p>}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="outline" disabled={!editable || !canPost} onClick={() => { setEditing(r); setStars(String(r.stars)); setText(r.text); }}>Edit</Button>
                    <Button size="sm" variant="ghost" loading={del.isPending && del.variables === r.id} onClick={() => del.mutate(r.id)}>Delete</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {editing && (
        <Modal open onClose={() => setEditing(null)} title="Edit review" footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
          <Field label="Rating" htmlFor="my-rv-stars"><Select id="my-rv-stars" value={stars} onChange={(e) => setStars(e.target.value)}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
          <Field label="Your review" htmlFor="my-rv-text"><Textarea id="my-rv-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        </Modal>
      )}
    </>
  );
}
