"use client";

import PrescriptionLogo from "@/components/clinical-documents/PrescriptionLogo";

type LogoUrlFieldProps = {
  value: string;
  onChange: (logoUrl: string) => void;
};

const inputClass =
  "w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

export function LogoUrlField({ value, onChange }: LogoUrlFieldProps) {
  return (
    <div className="space-y-3">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-on-surface-variant">Link do logo</span>
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://exemplo.com/logo.png"
          className={inputClass}
        />
      </label>
      <p className="text-xs text-on-surface-variant">
        Cole o link direto da imagem (PNG, JPG ou WebP). O logo aparece à
        direita no cabeçalho da receita e da declaração.
      </p>
      <div className="flex items-center gap-3 rounded-lg border border-outline-variant/40 bg-surface-container-low p-3">
        <span className="text-xs font-medium text-on-surface-variant">Prévia:</span>
        <PrescriptionLogo logoUrl={value} size="compact" />
      </div>
    </div>
  );
}
