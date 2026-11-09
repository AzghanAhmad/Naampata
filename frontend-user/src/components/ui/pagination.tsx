import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

/** Cursor (keyset) pagination, per Technical Stack 4.6: never page numbers. */
export function CursorPagination({
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  loading,
  summary,
}: {
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  loading?: boolean;
  summary?: React.ReactNode;
}) {
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 px-4 py-3">
      <p className="text-meta">{summary}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onPrevious} disabled={!hasPrevious || loading}>
          <ChevronLeft className="h-4 w-4" aria-hidden /> Previous
        </Button>
        <Button variant="outline" size="sm" onClick={onNext} disabled={!hasNext || loading}>
          Next <ChevronRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}

export function LoadMore({ onClick, loading, hasMore }: { onClick: () => void; loading?: boolean; hasMore: boolean }) {
  if (!hasMore) return null;
  return (
    <div className="flex justify-center py-4">
      <Button variant="outline" onClick={onClick} loading={loading}>
        Load more
      </Button>
    </div>
  );
}
