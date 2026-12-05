type ClinicalRecordIopPrintProps = {
  iopOd: string;
  iopOe: string;
  other: string;
};

/** Bloco PIO no estilo do exame oftalmológico (impressão). */
export function ClinicalRecordIopPrint({
  iopOd,
  iopOe,
  other,
}: ClinicalRecordIopPrintProps) {
  return (
    <div className="break-inside-avoid border border-black">
      <div className="oph-exam-print-header bg-black px-1 py-0.5 text-center text-[7px] font-bold uppercase leading-none text-white">
        Pressão intraocular
      </div>
      <div className="space-y-0.5 p-0.5 text-[7px] leading-tight">
        <p>
          <span className="font-semibold">O.D.: </span>
          {iopOd.trim() ? `${iopOd.trim()} mmHg` : "—"}
        </p>
        <p>
          <span className="font-semibold">O.E.: </span>
          {iopOe.trim() ? `${iopOe.trim()} mmHg` : "—"}
        </p>
        {other.trim() ? (
          <p>
            <span className="font-semibold">Outros: </span>
            {other.trim()}
          </p>
        ) : null}
      </div>
    </div>
  );
}
