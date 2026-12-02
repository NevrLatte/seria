"use client";

import { use } from "react";
import { AppHeader } from "@/components/layout/app-shell";
import { ExerciseDetail } from "@/features/exercises/detail";

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return (
    <>
      <AppHeader title="Ćwiczenie" back={{ href: "/cwiczenia", label: "Baza ćwiczeń" }} />
      <div className="max-w-[560px]">
        <ExerciseDetail slug={decodeURIComponent(slug)} compact />
      </div>
    </>
  );
}
