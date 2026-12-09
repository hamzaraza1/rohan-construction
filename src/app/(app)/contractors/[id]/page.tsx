"use client";

import { Suspense } from "react";
import { PartyDetailPage } from "@/components/domain/PartyPages";

export default function Page() {
  return (
    <Suspense>
      <PartyDetailPage type="CONTRACTOR" />
    </Suspense>
  );
}
