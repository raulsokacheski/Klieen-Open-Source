import type {
  VersionDiagramKey,
  VersionsDiagram,
  VersionSeverity,
} from "@/lib/clinical-documents/types/ophthalmic-exam";
import type { ReactNode } from "react";

type SlotProps = {
  diagramKey: VersionDiagramKey;
  label: string;
  value: VersionSeverity;
};

type VersionsDiagramLayoutProps = {
  diagram: VersionsDiagram;
  renderSlot: (props: SlotProps) => ReactNode;
  variant?: "form" | "print";
};

/** Traços com tamanho fixo (form e impressão). */
const STROKE = {
  h: "h-px",
  v: "w-px h-2.5",
  color: "bg-slate-800",
  printColor: "bg-black",
} as const;

type EyeGridConfig = {
  eye: "OD" | "OE";
  rlKey: VersionDiagramKey;
  rmKey: VersionDiagramKey;
  col2Top: { key: VersionDiagramKey; label: string };
  col2Bottom: { key: VersionDiagramKey; label: string };
  col3Top: { key: VersionDiagramKey; label: string };
  col3Bottom: { key: VersionDiagramKey; label: string };
  /** RM à esquerda, RL à direita (espelho do OD). */
  mirror: boolean;
};

function EyeVersionsGrid({
  config,
  diagram,
  renderSlot,
  isPrint,
}: {
  config: EyeGridConfig;
  diagram: VersionsDiagram;
  renderSlot: (props: SlotProps) => ReactNode;
  isPrint: boolean;
}) {
  const strokeColor = isPrint ? STROKE.printColor : STROKE.color;
  const boxW = isPrint ? "w-[6.75rem]" : "w-[7.75rem] sm:w-[8.25rem]";
  const headerClass = isPrint
    ? "text-[7px] font-bold uppercase leading-none text-black"
    : "text-[11px] font-bold uppercase tracking-wide text-slate-800";

  const endLeft = config.mirror ? config.rmKey : config.rlKey;
  const endRight = config.mirror ? config.rlKey : config.rmKey;
  const endLeftLabel = config.mirror ? "RM" : "RL";
  const endRightLabel = config.mirror ? "RL" : "RM";

  return (
    <div className={`flex shrink-0 flex-col ${boxW}`}>
      <div
        className={`mb-0.5 ${config.eye === "OD" ? "text-left" : "text-right"} ${headerClass}`}
      >
        {config.eye}
      </div>

      <div
        className={`grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] grid-rows-[auto_1.125rem_auto] items-center gap-x-px ${
          isPrint ? "gap-y-px" : "gap-y-0.5"
        }`}
      >
        {/* Linha superior */}
        <div aria-hidden />
        <div className="flex justify-center">
          {renderSlot({
            diagramKey: config.col2Top.key,
            label: config.col2Top.label,
            value: diagram[config.col2Top.key],
          })}
        </div>
        <div className="flex justify-center">
          {renderSlot({
            diagramKey: config.col3Top.key,
            label: config.col3Top.label,
            value: diagram[config.col3Top.key],
          })}
        </div>
        <div aria-hidden />

        {/* Linha central: extremos + traços */}
        <div className="flex items-center justify-end pr-0.5">
          {renderSlot({
            diagramKey: endLeft,
            label: endLeftLabel,
            value: diagram[endLeft],
          })}
        </div>

        <div className="relative col-span-2 flex h-full items-center">
          <div
            className={`pointer-events-none absolute inset-x-0 top-1/2 ${STROKE.h} -translate-y-1/2 ${strokeColor}`}
            aria-hidden
          />
          <div
            className={`pointer-events-none absolute left-1/4 top-1/2 ${STROKE.v} -translate-x-1/2 -translate-y-1/2 ${strokeColor}`}
            aria-hidden
          />
          <div
            className={`pointer-events-none absolute left-3/4 top-1/2 ${STROKE.v} -translate-x-1/2 -translate-y-1/2 ${strokeColor}`}
            aria-hidden
          />
        </div>

        <div className="flex items-center justify-start pl-0.5">
          {renderSlot({
            diagramKey: endRight,
            label: endRightLabel,
            value: diagram[endRight],
          })}
        </div>

        {/* Linha inferior */}
        <div aria-hidden />
        <div className="flex justify-center">
          {renderSlot({
            diagramKey: config.col2Bottom.key,
            label: config.col2Bottom.label,
            value: diagram[config.col2Bottom.key],
          })}
        </div>
        <div className="flex justify-center">
          {renderSlot({
            diagramKey: config.col3Bottom.key,
            label: config.col3Bottom.label,
            value: diagram[config.col3Bottom.key],
          })}
        </div>
        <div aria-hidden />
      </div>
    </div>
  );
}

const OD_CONFIG: EyeGridConfig = {
  eye: "OD",
  rlKey: "odRl",
  rmKey: "odRm",
  col2Top: { key: "odRs", label: "RS" },
  col2Bottom: { key: "odRi", label: "RI" },
  col3Top: { key: "odOi", label: "OI" },
  col3Bottom: { key: "odOs", label: "OS" },
  mirror: false,
};

const OE_CONFIG: EyeGridConfig = {
  eye: "OE",
  rlKey: "oeRl",
  rmKey: "oeRm",
  col2Top: { key: "oeOi", label: "OI" },
  col2Bottom: { key: "oeOs", label: "OS" },
  col3Top: { key: "oeRs", label: "RS" },
  col3Bottom: { key: "oeRi", label: "RI" },
  mirror: true,
};

export function VersionsDiagramLayout({
  diagram,
  renderSlot,
  variant = "form",
}: VersionsDiagramLayoutProps) {
  const isPrint = variant === "print";

  return (
    <div
      className={`mx-auto w-full max-w-2xl ${isPrint ? "px-0.5 py-0.5" : "px-1 py-1"}`}
    >
      <div className="flex items-start justify-center gap-3 sm:gap-6">
        <EyeVersionsGrid
          config={OD_CONFIG}
          diagram={diagram}
          renderSlot={renderSlot}
          isPrint={isPrint}
        />
        <EyeVersionsGrid
          config={OE_CONFIG}
          diagram={diagram}
          renderSlot={renderSlot}
          isPrint={isPrint}
        />
      </div>
    </div>
  );
}
