type ClinicalRecordSignatureFooterProps = {
  professionalName: string;
  registration: string;
};

export function ClinicalRecordSignatureFooter({
  professionalName,
  registration,
}: ClinicalRecordSignatureFooterProps) {
  return (
    <div className="document-print-footer clinical-footer shrink-0 border-t border-black/40 pt-2">
      <div className="mx-auto max-w-[70%] text-center">
        {professionalName ? (
          <p className="text-[9px] font-medium uppercase leading-none text-black/80">
            {professionalName}
          </p>
        ) : null}
        {registration ? (
          <p className="mt-0.5 text-[8px] leading-none text-black/55">
            {registration}
          </p>
        ) : null}
        <div
          className={`mx-auto mt-3 border-t border-black/80 pt-0.5 text-[8px] text-black/50 ${
            professionalName || registration ? "" : "mt-0"
          }`}
        >
          Assinatura e carimbo
        </div>
      </div>
    </div>
  );
}
