import type { ClinicalDnpDp } from "@/lib/clinical-documents/types/clinical-record";

function DnpDpCell({ label, value }: { label: string; value: string }) {
  return (
    <span className="clinical-text text-[8px] leading-tight whitespace-nowrap">
      <span className="font-semibold">{label}: </span>
      {value.trim() || "—"}
    </span>
  );
}

type ClinicalRecordDnpDpPrintProps = {
  dnpDp: ClinicalDnpDp;
};

/** Bloco compacto DNP/DP — Longe e Perto lado a lado para economizar espaço na folha. */
export function ClinicalRecordDnpDpPrint({ dnpDp }: ClinicalRecordDnpDpPrintProps) {
  const hint = dnpDp.toMeasure
    ? "Receita: A medir"
    : dnpDp.showOnPrescription
      ? "DNP incluída na RX final"
      : "DNP omitida na RX final";

  return (
    <section className="clinical-block mb-2 break-inside-avoid">
      <h3 className="clinical-section-title mb-0.5 text-[9px] font-bold uppercase tracking-wide text-black">
        DNP / DP
      </h3>
      <div className="grid grid-cols-2 gap-x-2">
        <div className="min-w-0">
          <p className="clinical-label mb-0.5 text-[8px] font-semibold leading-none">
            Longe
          </p>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <DnpDpCell label="DNP OD" value={dnpDp.od} />
            <DnpDpCell label="DNP OE" value={dnpDp.oe} />
            <DnpDpCell label="DP" value={dnpDp.dp} />
          </div>
        </div>
        <div className="min-w-0">
          <p className="clinical-label mb-0.5 text-[8px] font-semibold leading-none">
            Perto
          </p>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <DnpDpCell label="DNP OD" value={dnpDp.nearOd} />
            <DnpDpCell label="DNP OE" value={dnpDp.nearOe} />
            <DnpDpCell label="DP" value={dnpDp.nearDp} />
          </div>
        </div>
      </div>
      <p className="clinical-hint mt-0.5 text-[7px] text-black/55">{hint}</p>
    </section>
  );
}
