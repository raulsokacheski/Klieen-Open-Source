"use client";

import { useState } from "react";
import { ClearFieldsButton } from "@/components/clinical-documents/ClearFieldsButton";
import { ClinicalDateField } from "@/components/clinical-documents/ClinicalDateField";
import { ClinicalFichaExportChrome } from "@/components/clinical-documents/ClinicalFichaExportHeaderSlot";
import {
  buildAmountInWords,
  draftToStoredAmount,
  formatCurrencyFocusedDisplay,
  sanitizeCurrencyDraft,
} from "@/lib/clinical-documents/format/receipt-format";
import type { PaperSize } from "@/lib/clinical-documents/types/prescription";
import {
  resolveReceiptPrintPaperSize,
  type ReceiptCopies,
  type ReceiptPayload,
} from "@/lib/clinical-documents/types/receipt";
import { formatCPF } from "@/lib/validation/br-format";

type ReceiptFormProps = {
  value: ReceiptPayload;
  onChange: (next: ReceiptPayload) => void;
  onPrint: (paperSize?: PaperSize) => void | Promise<void>;
  onExportPdf: (paperSize?: PaperSize) => void | Promise<void>;
  isExportingPdf?: boolean;
  isPrinting?: boolean;
  exportPdfError?: string | null;
  exportDisabled?: boolean;
  /** Oculta Baixar/Imprimir (export só no preview do documento salvo). */
  hideExportActions?: boolean;
};

const inputClass =
  "w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

const textareaClass =
  "min-h-[80px] w-full resize-y rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm leading-relaxed text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

function Section({
  title,
  children,
  onClear,
}: {
  title: string;
  children: React.ReactNode;
  onClear?: () => void;
}) {
  return (
    <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-on-surface-variant">
          {title}
        </h2>
        {onClear ? (
          <ClearFieldsButton
            onClear={onClear}
            aria-label={`Limpar seção ${title}`}
          />
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-on-surface-variant">{label}</span>
      {children}
    </label>
  );
}

export default function ReceiptForm({
  value,
  onChange,
  onPrint,
  onExportPdf,
  isExportingPdf = false,
  isPrinting = false,
  exportPdfError = null,
  exportDisabled = false,
  hideExportActions = false,
}: ReceiptFormProps) {
  const [amountFocused, setAmountFocused] = useState(false);
  const [amountDraft, setAmountDraft] = useState("");

  const setPaperSize = (paperSize: PaperSize) => {
    // A5 não comporta 2 vias na mesma folha.
    onChange({
      ...value,
      paperSize,
      copies: paperSize === "a5" ? 1 : value.copies,
    });
  };

  const setCopies = (copies: ReceiptCopies) => {
    onChange({
      ...value,
      copies,
      paperSize: resolveReceiptPrintPaperSize({ ...value, copies }),
    });
  };

  const finalizeAmount = (draft: string) => {
    const amount = draftToStoredAmount(draft);
    const amountInWords = amount ? buildAmountInWords(amount) : "";
    onChange({
      ...value,
      amount,
      amountInWords: value.amountInWords.trim()
        ? value.amountInWords
        : amountInWords,
    });
  };

  const handleAmountFocus = () => {
    const draft = value.amount
      ? formatCurrencyFocusedDisplay(value.amount)
      : "";
    setAmountDraft(draft);
    setAmountFocused(true);
  };

  const handleAmountChange = (raw: string) => {
    setAmountDraft(sanitizeCurrencyDraft(raw));
  };

  const handleAmountBlur = () => {
    setAmountFocused(false);
    finalizeAmount(amountDraft);
  };

  return (
    <div className="flex flex-col gap-4 pb-2 print:hidden">
      {!hideExportActions ? (
        <ClinicalFichaExportChrome
          paperSize={resolveReceiptPrintPaperSize(value)}
          onPaperSizeChange={setPaperSize}
          onDownloadPdf={(size) => {
            setPaperSize(size);
            return onExportPdf(resolveReceiptPrintPaperSize({ ...value, paperSize: size }));
          }}
          onPrint={(size) => {
            setPaperSize(size);
            return onPrint(resolveReceiptPrintPaperSize({ ...value, paperSize: size }));
          }}
          isExporting={isExportingPdf}
          isPrinting={isPrinting}
          exportError={exportPdfError}
          disabled={exportDisabled}
        />
      ) : null}
      <Section
        title="Vias do recibo"
        onClear={() => setCopies(1)}
      >
        <div className="flex flex-wrap gap-3">
          {(
            [
              { id: 1 as const, label: "1 via" },
              { id: 2 as const, label: "2 vias" },
            ] as const
          ).map((option) => (
            <label
              key={option.id}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                value.copies === option.id
                  ? "border-on-surface bg-on-surface text-surface"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
              }`}
            >
              <input
                type="radio"
                name="receiptCopies"
                value={option.id}
                checked={value.copies === option.id}
                onChange={() => setCopies(option.id)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-on-surface-variant">
          Com 2 vias, a impressão traz duas cópias na mesma folha A4 (1ª e 2ª via),
          separadas por linha de corte. Em A5 só é possível 1 via.
        </p>
      </Section>

      <Section
        title="Dados do recibo"
        onClear={() => {
          setAmountDraft("");
          setAmountFocused(false);
          onChange({
            ...value,
            payerName: "",
            payerCpf: "",
            amount: "",
            amountInWords: "",
            description: "",
            footer: {
              city: "",
              date: new Date().toISOString().slice(0, 10),
            },
          });
        }}
      >
        <div className="grid gap-3">
          <Field label="Recebi de">
            <input
              type="text"
              value={value.payerName}
              onChange={(e) =>
                onChange({ ...value, payerName: e.target.value })
              }
              placeholder="Nome do paciente ou responsável"
              className={inputClass}
            />
          </Field>
          <Field label="CPF (opcional)">
            <input
              type="text"
              inputMode="numeric"
              value={value.payerCpf ?? ""}
              onChange={(e) =>
                onChange({ ...value, payerCpf: formatCPF(e.target.value) })
              }
              placeholder="000.000.000-00"
              className={inputClass}
            />
          </Field>
          <Field label="Valor (R$)">
            <input
              type="text"
              inputMode="decimal"
              value={
                amountFocused
                  ? amountDraft
                  : formatCurrencyFocusedDisplay(value.amount)
              }
              onFocus={handleAmountFocus}
              onChange={(e) => handleAmountChange(e.target.value)}
              onBlur={handleAmountBlur}
              placeholder="0,00"
              className={inputClass}
            />
          </Field>
          <Field label="Valor por extenso">
            <textarea
              value={value.amountInWords}
              onChange={(e) =>
                onChange({ ...value, amountInWords: e.target.value })
              }
              onBlur={() => {
                if (!value.amountInWords.trim() && value.amount) {
                  onChange({
                    ...value,
                    amountInWords: buildAmountInWords(value.amount),
                  });
                }
              }}
              rows={2}
              placeholder="Preenchido automaticamente ao informar o valor"
              className={textareaClass}
            />
          </Field>
          <Field label="Referente a">
            <textarea
              value={value.description}
              onChange={(e) =>
                onChange({ ...value, description: e.target.value })
              }
              rows={3}
              placeholder="Consulta optométrica, armação, lentes…"
              className={textareaClass}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Cidade">
              <input
                type="text"
                value={value.footer.city}
                onChange={(e) =>
                  onChange({
                    ...value,
                    footer: { ...value.footer, city: e.target.value },
                  })
                }
                placeholder="Cidade"
                className={inputClass}
              />
            </Field>
            <Field label="Data">
              <ClinicalDateField
                value={value.footer.date}
                onChange={(date) =>
                  onChange({
                    ...value,
                    footer: { ...value.footer, date },
                  })
                }
                dialogTitle="Data"
                yearSpan={40}
                disallowFuture
              />
            </Field>
          </div>
        </div>
      </Section>
    </div>
  );
}
