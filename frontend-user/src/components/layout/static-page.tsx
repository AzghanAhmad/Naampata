import { PageHeader, type Crumb } from "./page-header";

/** Shared frame for standalone and legal pages: readable measure, semantic headings. */
export function StaticPage({
  title,
  description,
  meta,
  breadcrumbs,
  children,
}: {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  breadcrumbs?: Crumb[];
  children: React.ReactNode;
}) {
  return (
    <div className="container-page py-10">
      <div className="mx-auto max-w-3xl">
        <PageHeader title={title} description={description} breadcrumbs={breadcrumbs ?? [{ label: "Home", href: "/" }, { label: title }]} />
        {meta && <div className="-mt-3 mb-6 text-caption">{meta}</div>}
        <div className="space-y-5 text-body text-ink/90 [&_h2]:mt-8 [&_h2]:text-section-title [&_li]:ml-5 [&_li]:list-disc">{children}</div>
      </div>
    </div>
  );
}
