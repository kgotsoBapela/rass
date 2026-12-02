"use client";

import { useSearchParams } from "next/navigation";

export function LinkError() {
  const params = useSearchParams();
  if (params.get("error") !== "link") return null;
  return (
    <p role="alert" className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
      That link has expired or was already used. Sign in, or ask for a new reset link below.
    </p>
  );
}
