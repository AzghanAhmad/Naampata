import { redirect } from "next/navigation";

/** Friendly alias; the canonical search URL is /search?q= (PRD-02). */
export default async function SearchAliasPage({ params }: { params: Promise<{ query: string }> }) {
  const { query } = await params;
  redirect(`/search?q=${encodeURIComponent(decodeURIComponent(query))}`);
}
