import { cn } from "@/lib/cn";

export function Card({ className, children, as: Tag = "div", interactive }: { className?: string; children: React.ReactNode; as?: "div" | "section" | "article"; interactive?: boolean }) {
  return <Tag className={cn("rounded-2xl border border-line bg-surface shadow-card", interactive && "hover-pop", className)}>{children}</Tag>;
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4", className)}>
      <div className="min-w-0">
        <h2 className="text-card-title">{title}</h2>
        {description && <p className="mt-0.5 text-meta">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}
