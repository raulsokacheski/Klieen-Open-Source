import DocumentHeader from "@/components/clinical-documents/DocumentHeader";
import { DocumentPaperFrame } from "@/components/clinical-documents/DocumentPaperFrame";
import {
  PATIENT_SEX_OPTIONS,
  REFERRAL_SOURCE_OPTIONS,
  RISK_MARKER_OPTIONS,
  WORK_STATUS_OPTIONS,
  YES_NO_OPTIONS,
} from "@/lib/clinical-documents/psicanalise-record-options";
import type { PsicanaliseRecordPayload } from "@/lib/clinical-documents/types/psicanalise-record";
import { normalizePsicanaliseRecordSections } from "@/lib/clinical-documents/types/psicanalise-record";

type PsicanaliseRecordPreviewProps = {
  data: PsicanaliseRecordPayload;
};

function formatDate(value: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function labelFor<T extends { value: string; label: string }>(
  options: readonly T[],
  value: string,
) {
  return options.find((opt) => opt.value === value)?.label ?? "";
}

function Block({ title, text }: { title: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <div className="mb-2">
      <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wide">{title}</p>
      <p className="whitespace-pre-wrap text-[11px] leading-relaxed">{text}</p>
    </div>
  );
}

export default function PsicanaliseRecordPreview({
  data,
}: PsicanaliseRecordPreviewProps) {
  const isA5 = data.paperSize === "a5";
  const sections = normalizePsicanaliseRecordSections(data.sections);
  const activeRisks = RISK_MARKER_OPTIONS.filter(
    (opt) => data.riskMarkers[opt.value],
  )
    .map((opt) => opt.label)
    .join("; ");

  return (
    <DocumentPaperFrame paperSize={isA5 ? "a5" : "a4"}>
    <article
      id="psicanalise-record-print-root"
      className={`psychoanalysis-record-page relative w-full bg-white text-black shadow-lg print:shadow-none ${
        isA5 ? "min-h-[210mm] p-[5mm]" : "min-h-[297mm] p-[8mm]"
      }`}
    >
      <DocumentHeader header={data.header} compact />

      <div className="mb-2 flex items-end justify-between gap-3 border-b-2 border-black pb-1">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.08em]">
          Prontuário e anamnese psicanalítica
        </h2>
        <p className="shrink-0 text-[8px]">
          <span className="font-bold">Primeiro atendimento:</span>{" "}
          {formatDate(data.firstAppointmentDate) || "____/____/______"}
        </p>
      </div>

      <section className="mb-2 text-[10px] leading-snug">
        {sections.patientIdentification ? (
          <>
        <p>
          <span className="font-bold">Nome:</span> {data.patient.fullName || "—"}
        </p>
        {data.patient.phone ? (
          <p>
            <span className="font-bold">Telefone:</span> {data.patient.phone}
          </p>
        ) : null}
        {data.patient.birthDate ? (
          <p>
            <span className="font-bold">Nascimento:</span>{" "}
            {formatDate(data.patient.birthDate)}
          </p>
        ) : null}
        {data.patient.occupation ? (
          <p>
            <span className="font-bold">Profissão:</span> {data.patient.occupation}
          </p>
        ) : null}
        {data.patient.sex ? (
          <p>
            <span className="font-bold">Sexo:</span>{" "}
            {labelFor(PATIENT_SEX_OPTIONS, data.patient.sex)}
          </p>
        ) : null}
        {data.patient.address ? (
          <p>
            <span className="font-bold">Endereço:</span> {data.patient.address}
          </p>
        ) : null}
        {data.referral.source ? (
          <p>
            <span className="font-bold">Encaminhamento:</span>{" "}
            {labelFor(REFERRAL_SOURCE_OPTIONS, data.referral.source)}
          </p>
        ) : null}
          </>
        ) : null}
      </section>

      {sections.referralAndComplaint ? (
        <>
      <Block title="Motivo do encaminhamento" text={data.referral.reason} />
      <Block title="Queixa principal / demanda" text={data.chiefComplaint} />
        </>
      ) : null}
      {sections.clinicalHistory ? (
        <>
      <Block title="Histórico familiar" text={data.familyHistory} />
      {data.previousTreatment.duration || data.previousTreatment.interruptionReason ? (
        <Block
          title="Tratamentos anteriores"
          text={[data.previousTreatment.duration, data.previousTreatment.interruptionReason]
            .filter(Boolean)
            .join(" — ")}
        />
      ) : null}
        </>
      ) : null}
      {sections.riskMarkers && activeRisks ? (
        <Block title="Indicadores de atenção" text={activeRisks} />
      ) : null}
      {sections.lifeAndAgreement ? (
        <>
      <Block
        title="Infância e adolescência"
        text={data.lifeHistory.childhoodAndAdolescence}
      />
      <Block
        title="Vida afetiva e sexualidade"
        text={data.lifeHistory.affectiveLifeAndSexuality}
      />
      <Block
        title="Rotina, sono e alimentação"
        text={data.lifeHistory.routineSleepAndNutrition}
      />
      {data.work.status ? (
        <Block
          title="Trabalho"
          text={`${labelFor(WORK_STATUS_OPTIONS, data.work.status)}${data.work.duration ? ` — ${data.work.duration}` : ""}`}
        />
      ) : null}
      <Block
        title="Transferência e contratransferência"
        text={data.clinicalImpressions.transferenceAndCountertransference}
      />
      <Block title="Discurso e postura" text={data.clinicalImpressions.speechAndPosture} />
      {data.therapeuticAgreement.frequency || data.therapeuticAgreement.schedule ? (
        <Block
          title="Acordo terapêutico"
          text={[
            data.therapeuticAgreement.frequency &&
              `Frequência: ${data.therapeuticAgreement.frequency}`,
            data.therapeuticAgreement.schedule &&
              `Horário: ${data.therapeuticAgreement.schedule}`,
            data.therapeuticAgreement.sessionValue &&
              `Valor: R$ ${data.therapeuticAgreement.sessionValue}`,
            data.therapeuticAgreement.absencePolicyAgreed &&
              `Política de faltas: ${labelFor(YES_NO_OPTIONS, data.therapeuticAgreement.absencePolicyAgreed)}`,
          ]
            .filter(Boolean)
            .join("\n")}
        />
      ) : null}
        </>
      ) : null}

      <div className="document-print-footer mt-6 border-t border-black pt-3 text-[10px]">
        <p>
          {data.footer.city ? `${data.footer.city}, ` : ""}
          {formatDate(data.footer.date) || "____/____/______"}
        </p>
        <div className="mt-8 flex justify-center">
          <div className="w-56 border-t border-black pt-1 text-center text-[9px]">
            Assinatura do profissional
          </div>
        </div>
      </div>
    </article>
    </DocumentPaperFrame>
  );
}
