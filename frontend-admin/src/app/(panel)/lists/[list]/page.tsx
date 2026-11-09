"use client";

import { notFound, useParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { useList } from "@/features/settings/hooks/use-settings";
import { ListEditor } from "@/features/settings/components/list-editor";
import { listMeta } from "@/constants/lists";
import type { ListId } from "@/types/setting";

export default function ListEditorPage() {
  const { list: id } = useParams<{ list: string }>();
  const meta = listMeta(id);
  if (!meta) notFound();
  return <ListEditorScreen id={meta.id} />;
}

function ListEditorScreen({ id }: { id: ListId }) {
  const meta = listMeta(id)!;
  const query = useList(id);
  return (
    <RequirePermission permission={meta.permission}>
      <QueryBoundary query={query}>
        {(list) => (
          <>
            <PageHeader back={{ href: "/lists", label: "Lists" }} title={list.name} description={`${list.description} (${list.specRef})`} />
            <ListEditor list={list} meta={meta} />
          </>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
