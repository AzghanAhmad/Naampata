import { Star } from "lucide-react";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import type { ItemDetail } from "@/types/item";

export function ItemReviews({ item }: { item: ItemDetail }) {
  if (!item.reviews) return null;
  return (
    <Card>
      <CardHeader title="Reviews" description="RV 1.3" />
      {item.reviews.length === 0 ? (
        <EmptyState title="No reviews" />
      ) : (
        <ul className="divide-y divide-line">
          {item.reviews.map((r) => (
            <li key={r.id} className="px-5 py-3 text-sm">
              <p className="flex items-center gap-2 font-medium">
                {r.author}
                <span className="flex items-center gap-0.5 text-brand-600" aria-label={`${r.rating} of 5`}>
                  {Array.from({ length: r.rating }, (_, i) => <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden />)}
                </span>
              </p>
              <p className="mt-0.5">{r.text}</p>
              <p className="text-caption">{formatDate(r.at)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ActionsTaken({ item }: { item: ItemDetail }) {
  return (
    <Card>
      <CardHeader title="Actions taken" />
      {item.actionsTaken.length === 0 ? (
        <EmptyState title="No admin actions yet" />
      ) : (
        <ul className="divide-y divide-line">
          {item.actionsTaken.map((a, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
              <span><strong>{a.action}</strong> · {a.reason} · {a.adminName}</span>
              <span className="text-caption">{formatDateTime(a.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
