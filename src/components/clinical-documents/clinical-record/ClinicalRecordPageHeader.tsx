import DocumentHeader from "@/components/clinical-documents/DocumentHeader";
import { formatCityAndDate } from "@/lib/clinical-documents/format/declaration-format";
import type { PrescriptionPayload } from "@/lib/clinical-documents/types/prescription";

type ClinicalRecordPageHeaderProps = {
  pageNumber: number;
  totalPages: number;
  showPagination?: boolean;
  header: PrescriptionPayload["header"];
  showLogo: boolean;
  showProfessionalHeader: boolean;
  showFooterMeta: boolean;
  city: string;
  date: string;
};

/** Cabeçalho repetido em cada folha da ficha (profissional + título + paginação). */
export function ClinicalRecordPageHeader({
  pageNumber,
  totalPages,
  showPagination = true,
  header,
  showLogo,
  showProfessionalHeader,
  showFooterMeta,
  city,
  date,
}: ClinicalRecordPageHeaderProps) {
  return (
    <>
      {showLogo || showProfessionalHeader ? (
        <DocumentHeader
          header={header}
          compact
          showLogo={showLogo}
          showProfessionalInfo={showProfessionalHeader}
        />
      ) : null}

      <div className="clinical-title-row mb-2 flex items-end justify-between gap-2 border-b border-black pb-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="text-[11px] font-bold uppercase leading-none tracking-wide">
            Ficha clínica
          </h2>
          {showPagination && totalPages > 1 ? (
            <p
              className="clinical-text text-[8px] font-medium leading-none text-black/70"
              aria-label={`Página ${pageNumber} de ${totalPages}`}
            >
              Página {pageNumber} de {totalPages}
            </p>
          ) : null}
        </div>
        {showFooterMeta ? (
          <p className="clinical-text shrink-0 text-right text-[8px] leading-tight">
            {formatCityAndDate(city, date, " · ")}
          </p>
        ) : null}
      </div>
    </>
  );
}
