"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui";

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="min-w-56 flex-1">
      <label className="sr-only" htmlFor={`search-${label}`}>
        {label}
      </label>
      <Input id={`search-${label}`} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} leftIcon={<Search className="h-4 w-4" />} />
    </div>
  );
}
