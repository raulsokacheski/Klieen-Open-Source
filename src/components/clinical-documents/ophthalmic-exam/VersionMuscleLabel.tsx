import {
  formatVersionSeverityShort,
  type VersionSeverity,
} from "@/lib/clinical-documents/types/ophthalmic-exam";

/** Sigla + símbolo na mesma linha (ex.: RS +). */
export function VersionMusclePrintText({
  label,
  value,
}: {
  label: string;
  value: VersionSeverity;
}) {
  const suffix = formatVersionSeverityShort(value);
  return (
    <span className="whitespace-nowrap bg-white text-[6px] font-bold leading-none text-black">
      {label}
      {suffix ? ` ${suffix}` : ""}
    </span>
  );
}

/** Rótulo no diagrama (formulário e impressão). */
export function VersionMuscleLabel({
  label,
  value,
  isPrint = false,
}: {
  label: string;
  value: VersionSeverity;
  isPrint?: boolean;
}) {
  if (isPrint) {
    return <VersionMusclePrintText label={label} value={value} />;
  }

  const suffix = formatVersionSeverityShort(value);

  return (
    <span className="whitespace-nowrap bg-white px-0.5 text-[11px] font-bold leading-none text-on-surface">
      {label}
      {suffix ? (
        <span className="ml-0.5 font-semibold text-on-surface-variant">{suffix}</span>
      ) : null}
    </span>
  );
}
