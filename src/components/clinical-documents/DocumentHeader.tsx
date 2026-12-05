import PrescriptionLogo from "@/components/clinical-documents/PrescriptionLogo";
import { formatPhoneMask } from "@/lib/clinical-documents/format/prescription-format";
import type { PrescriptionPayload } from "@/lib/clinical-documents/types/prescription";

type DocumentHeaderProps = {
  header: PrescriptionPayload["header"];
  /** Ficha clínica: cabeçalho mais baixo para caber em uma folha. */
  compact?: boolean;
  /** Exibir logo à direita (ficha clínica: seção Logo). */
  showLogo?: boolean;
  /** Exibir nome, título e contato (ficha clínica: seção Cabeçalho). */
  showProfessionalInfo?: boolean;
};

/** Cabeçalho idêntico na receita e na declaração (logo à direita). */
export default function DocumentHeader({
  header,
  compact = false,
  showLogo = true,
  showProfessionalInfo = true,
}: DocumentHeaderProps) {
  if (!showLogo && !showProfessionalInfo) return null;

  const isClinicBrand = Boolean(header.attendingProfessionalName?.trim());
  const attendingName = header.attendingProfessionalName?.trim() ?? "";
  const attendingRegistration = header.attendingRegistration?.trim() ?? "";
  const brandName = header.professionalName?.trim() || "Nome do profissional";
  const phone = header.phone?.trim()
    ? `Tel: ${formatPhoneMask(header.phone)}`
    : "";

  if (compact) {
    return (
      <div
        className={`document-print-header clinical-compact-header mb-2 grid items-start gap-x-2 border-b border-black pb-1.5 ${
          showLogo && showProfessionalInfo
            ? "grid-cols-[minmax(0,1fr)_auto]"
            : "grid-cols-1"
        } ${showLogo && !showProfessionalInfo ? "justify-items-end" : ""}`}
      >
        {showProfessionalInfo ? (
          <div className="min-w-0 text-[10px] leading-tight">
            <p className="text-[11px] font-bold uppercase leading-tight tracking-wide">
              {brandName}
            </p>
            {!isClinicBrand && header.professionalTitle ? (
              <p className="mt-0.5 text-[9px] font-medium uppercase leading-tight">
                {header.professionalTitle}
              </p>
            ) : null}
            {!isClinicBrand ? (
              <p className="mt-0.5 text-[9px] leading-tight text-black/80">
                {[header.registration, phone].filter(Boolean).join(" · ")}
              </p>
            ) : (
              <div className="mt-0.5 space-y-0.5">
                {phone ? (
                  <p className="text-[9px] leading-tight text-black/80">{phone}</p>
                ) : null}
                {attendingName ? (
                  <p className="pt-0.5 text-[9px] leading-tight">
                    <span className="font-semibold uppercase tracking-wide">
                      Atendido por:{" "}
                    </span>
                    <span className="font-medium uppercase">{attendingName}</span>
                    {attendingRegistration ? (
                      <span className="text-black/75">
                        {" "}
                        · {attendingRegistration}
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
        {showLogo ? (
          <div className="document-print-logo shrink-0 justify-self-end">
            <PrescriptionLogo logoUrl={header.logoUrl} size="compact" />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`document-print-header mb-3 grid items-start gap-x-4 border-b border-black pb-3 ${
        showLogo && showProfessionalInfo
          ? "grid-cols-[minmax(0,1fr)_auto]"
          : "grid-cols-1"
      } ${showLogo && !showProfessionalInfo ? "justify-items-end" : ""}`}
    >
      {showProfessionalInfo ? (
        <div className="min-w-0 space-y-0.5 text-sm leading-snug">
          <p className="text-base font-bold uppercase tracking-wide">{brandName}</p>
          {!isClinicBrand && header.professionalTitle ? (
            <p className="font-medium uppercase text-black/85">
              {header.professionalTitle}
            </p>
          ) : null}
          {!isClinicBrand && header.registration ? (
            <p className="text-black/85">{header.registration}</p>
          ) : null}
          {phone ? <p className="text-black/85">{phone}</p> : null}
          {isClinicBrand && attendingName ? (
            <p className="pt-1.5 text-[13px] leading-snug">
              <span className="font-semibold uppercase tracking-wide">
                Atendido por:
              </span>{" "}
              <span className="font-medium uppercase">{attendingName}</span>
            </p>
          ) : null}
          {isClinicBrand && attendingRegistration ? (
            <p className="text-[13px] text-black/80">{attendingRegistration}</p>
          ) : null}
        </div>
      ) : null}
      {showLogo ? (
        <div className="document-print-logo shrink-0 justify-self-end self-start">
          <PrescriptionLogo logoUrl={header.logoUrl} size="document" />
        </div>
      ) : null}
    </div>
  );
}
