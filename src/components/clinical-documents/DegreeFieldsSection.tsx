"use client";

import type { ReactNode } from "react";
import { DegreeFieldsHeader } from "@/components/clinical-documents/ClearFieldsButton";

type DegreeFieldsSectionProps = {
  title: string;
  subtitle?: string;
  distance: "far" | "near";
  onClear: () => void;
  children: ReactNode;
};

/** Cartão de grau (longe ou perto), separado da acuidade visual. */
export function DegreeFieldsSection({
  title,
  subtitle,
  distance,
  onClear,
  children,
}: DegreeFieldsSectionProps) {
  return (
    <section className="space-y-3 rounded-xl border border-outline-variant/45 bg-surface-container-lowest p-3 sm:p-4">
      <header className="border-b border-outline-variant/30 pb-2.5">
        <DegreeFieldsHeader
          title={title}
          subtitle={subtitle}
          distance={distance}
          onClear={onClear}
        />
      </header>
      {children}
    </section>
  );
}
