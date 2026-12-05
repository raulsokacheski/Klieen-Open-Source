import { ClinicalRecordIopPrint } from "@/components/clinical-documents/clinical-record/ClinicalRecordIopPrint";
import { VersionsDiagramPrint } from "@/components/clinical-documents/ophthalmic-exam/VersionsDiagramPrint";
import type { ReactNode } from "react";
import {
  BIOMICROSCOPY_ROWS,
  COVER_TEST_ROWS,
  formatIsntRuleLabel,
  formatPupilDiameterMm,
  OPHTHALMOSCOPY_ROWS,
  PUPILLARY_REFLEX_COLUMNS,
  isOphthalmicSectionEnabled,
  normalizeOphthalmicExamSections,
  type OphthalmicExamModule,
  type OphthalmicExamSectionId,
} from "@/lib/clinical-documents/types/ophthalmic-exam";

export type ClinicalRecordIopPrintData = {
  iopOd: string;
  iopOe: string;
  other: string;
};

export type OphthalmicExamPrintBlock = {
  id: string;
  node: ReactNode;
};

function PrintHeader({
  title,
  italic = false,
}: {
  title: string;
  italic?: boolean;
}) {
  return (
    <div
      className={`oph-exam-print-header bg-black px-1 py-0.5 text-center text-[7px] font-bold leading-none text-white ${
        italic ? "italic" : "uppercase"
      }`}
    >
      {title}
    </div>
  );
}

function PrintResultMethodBlock({
  title,
  test,
}: {
  title: string;
  test: { resultado: string; metodo: string };
}) {
  return (
    <div className="break-inside-avoid border border-black">
      <PrintHeader title={title} italic />
      <div className="grid grid-cols-2 divide-x divide-black text-[7px]">
        <p className="p-0.5">
          <span className="font-semibold">Resultado: </span>
          {test.resultado || "—"}
        </p>
        <p className="p-0.5">
          <span className="font-semibold">Método: </span>
          {test.metodo || "—"}
        </p>
      </div>
    </div>
  );
}

function PrintCell({ children }: { children: ReactNode }) {
  return (
    <span className="block min-h-[10px] text-[7px] leading-tight">
      {children || "\u00a0"}
    </span>
  );
}

const PRINT_EXAM_LABEL_CELL =
  "w-[5.25rem] min-w-[5.25rem] whitespace-nowrap border-r border-black/60 px-0.5 py-0 font-medium leading-tight";

/** Sub-blocos do exame oftálmico — cada um pode ir para uma página diferente na ficha. */
export function buildOphthalmicExamPrintBlocks(
  exam: OphthalmicExamModule,
  iop?: ClinicalRecordIopPrintData,
): OphthalmicExamPrintBlock[] {
  const sections = normalizeOphthalmicExamSections(exam.sections);
  const show = (id: OphthalmicExamSectionId) =>
    isOphthalmicSectionEnabled(sections, id);

  const blocks: OphthalmicExamPrintBlock[] = [];

  const renderOphthalmoscopyCol = (eye: "od" | "oe", label: string) => (
    <div className="min-w-0 flex-1 border border-black">
      <p className="border-b border-black bg-black/5 py-0.5 text-center text-[7px] font-bold">
        {label}
      </p>
      <table className="w-full border-collapse text-[7px]">
        <tbody>
          {OPHTHALMOSCOPY_ROWS.map((row) => (
            <tr key={row.key} className="border-b border-black/60">
              <td className={PRINT_EXAM_LABEL_CELL}>{row.label}</td>
              <td className="px-0.5 py-0 text-center tabular-nums">
                <PrintCell>{exam.ophthalmoscopy[eye][row.key]}</PrintCell>
              </td>
            </tr>
          ))}
          <tr className="border-b border-black/60">
            <td className={PRINT_EXAM_LABEL_CELL}>Regra ISNT</td>
            <td className="px-0.5 py-0 text-center font-semibold tabular-nums">
              <PrintCell>
                {formatIsntRuleLabel(exam.ophthalmoscopy[eye].isntRule)}
              </PrintCell>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  if (show("ophthalmoscopy")) {
    blocks.push({
      id: "ophthalmoscopy",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="Oftalmoscopia" />
          <div className="flex gap-px bg-black/10 p-px">
            {renderOphthalmoscopyCol("od", "O.D.")}
            {renderOphthalmoscopyCol("oe", "O.E.")}
          </div>
        </div>
      ),
    });
  }

  if (show("biomicroscopy")) {
    blocks.push({
      id: "biomicroscopy",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="Biomicroscopia" />
          <table className="w-full border-collapse text-[7px]">
            <thead>
              <tr className="border-b border-black bg-black/5">
                <th className="w-[5.25rem] min-w-[5.25rem] border-r border-black/60 px-0.5 py-0 text-left" />
                <th className="border-r border-black/60 px-0.5 py-0 font-semibold">
                  O.D.
                </th>
                <th className="px-0.5 py-0 font-semibold">O.E.</th>
              </tr>
            </thead>
            <tbody>
              {BIOMICROSCOPY_ROWS.map((row) => (
                <tr key={row.key} className="border-b border-black/60">
                  <td className={`${PRINT_EXAM_LABEL_CELL} text-left`}>
                    {row.label}
                  </td>
                  <td className="border-r border-black/60 px-0.5 py-0 text-center">
                    <PrintCell>{exam.biomicroscopy[row.key].od}</PrintCell>
                  </td>
                  <td className="px-0.5 py-0 text-center">
                    <PrintCell>{exam.biomicroscopy[row.key].oe}</PrintCell>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    });
  }

  if (show("pupillaryReflexes")) {
    blocks.push({
      id: "pupillaryReflexes",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="Reflexos pupilares" />
          <table className="w-full border-collapse text-[7px]">
            <thead>
              <tr className="border-b border-black bg-black/5">
                <th className="w-6 border-r border-black/60" />
                {PUPILLARY_REFLEX_COLUMNS.map((col, i) => (
                  <th
                    key={col.key}
                    className={`px-0.5 font-semibold ${
                      i < PUPILLARY_REFLEX_COLUMNS.length - 1
                        ? "border-r border-black/60"
                        : ""
                    }`}
                  >
                    {col.printLabel ?? col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(["od", "oe"] as const).map((eye) => (
                <tr key={eye} className="border-b border-black/60">
                  <td className="border-r border-black/60 px-0.5 font-bold uppercase">
                    {eye === "od" ? "OD" : "OE"}
                  </td>
                  {PUPILLARY_REFLEX_COLUMNS.map((col, i) => (
                    <td
                      key={col.key}
                      className={`px-0.5 text-center ${
                        i < PUPILLARY_REFLEX_COLUMNS.length - 1
                          ? "border-r border-black/60"
                          : ""
                      }`}
                    >
                      <PrintCell>
                        {col.key === "diametro"
                          ? formatPupilDiameterMm(
                              exam.pupillaryReflexes[eye].diametro,
                            )
                          : exam.pupillaryReflexes[eye][col.key]}
                      </PrintCell>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    });
  }

  if (show("ductions")) {
    blocks.push({
      id: "ductions",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="Duções" />
          <div className="space-y-0.5 p-0.5 text-[7px]">
            <p>
              <span className="font-semibold">O.D.: </span>
              {exam.ductions.od || "—"}
            </p>
            <p>
              <span className="font-semibold">O.E.: </span>
              {exam.ductions.oe || "—"}
            </p>
            <p>
              <span className="font-semibold">Obs.: </span>
              {exam.ductions.obs || "—"}
            </p>
          </div>
        </div>
      ),
    });
  }

  if (show("kappaHirschberg")) {
    blocks.push({
      id: "kappaHirschberg",
      node: (
        <div className="break-inside-avoid border border-black">
          <table className="w-full border-collapse text-[7px]">
            <thead>
              <tr className="border-b border-black bg-black text-white">
                <th className="w-6 border-r border-white/20 px-0.5 py-0" />
                <th className="border-r border-white/20 px-0.5 py-0 text-center text-[7px] font-bold italic">
                  Kappa
                </th>
                <th className="px-0.5 py-0 text-center text-[7px] font-bold italic">
                  Hirschberg
                </th>
              </tr>
            </thead>
            <tbody>
              {(["od", "oe"] as const).map((eye) => (
                <tr key={eye} className="border-b border-black/60 last:border-b-0">
                  <td className="border-r border-black/60 px-0.5 py-0 font-bold uppercase">
                    {eye === "od" ? "OD" : "OE"}
                  </td>
                  <td className="border-r border-black/60 px-0.5 py-0 text-center">
                    <PrintCell>{exam.kappaHirschberg.kappa[eye]}</PrintCell>
                  </td>
                  <td className="px-0.5 py-0 text-center">
                    <PrintCell>{exam.kappaHirschberg.hirschberg[eye]}</PrintCell>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    });
  }

  if (show("versions")) {
    blocks.push({
      id: "versions",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="Versões" />
          <VersionsDiagramPrint diagram={exam.versions.diagram} />
          {exam.versions.obs ? (
            <p className="border-t border-black/40 p-0.5 text-[7px] leading-tight">
              <span className="font-semibold">Obs.: </span>
              {exam.versions.obs}
            </p>
          ) : null}
        </div>
      ),
    });
  }

  if (show("stereopsis")) {
    blocks.push({
      id: "stereopsis",
      node: (
        <PrintResultMethodBlock title="Estereopsia" test={exam.stereopsis} />
      ),
    });
  }

  if (show("aca")) {
    blocks.push({
      id: "aca",
      node: <PrintResultMethodBlock title="AC/A" test={exam.aca} />,
    });
  }

  if (show("ishihara")) {
    blocks.push({
      id: "ishihara",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="Ishihara" italic />
          <p className="p-0.5 text-[7px]">
            <span className="font-semibold">Resultado: </span>
            {exam.ishihara.resultado || "—"}
          </p>
        </div>
      ),
    });
  }

  if (iop) {
    blocks.push({
      id: "iop",
      node: (
        <ClinicalRecordIopPrint
          iopOd={iop.iopOd}
          iopOe={iop.iopOe}
          other={iop.other}
        />
      ),
    });
  }

  if (show("coverTest")) {
    blocks.push({
      id: "coverTest",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="Cover test" />
          <table className="w-full border-collapse text-[7px]">
            <thead>
              <tr className="border-b border-black bg-black/5">
                <th className="w-8 border-r border-black/60 px-0.5 py-0 text-left" />
                <th className="border-r border-black/60 px-0.5 py-0 font-semibold">
                  SC
                </th>
                <th className="px-0.5 py-0 font-semibold">CC</th>
              </tr>
            </thead>
            <tbody>
              {COVER_TEST_ROWS.map((row) => (
                <tr key={row.key} className="border-b border-black/60 last:border-b-0">
                  <td className="border-r border-black/60 px-0.5 py-0 font-semibold">
                    {row.label}
                  </td>
                  <td className="border-r border-black/60 px-0.5 py-0 text-center">
                    <PrintCell>{exam.coverTest[row.key].sc}</PrintCell>
                  </td>
                  <td className="px-0.5 py-0 text-center">
                    <PrintCell>{exam.coverTest[row.key].cc}</PrintCell>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    });
  }

  if (show("keratometry")) {
    blocks.push({
      id: "keratometry",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="Ceratometria" />
          <div className="space-y-0.5 p-0.5 text-[7px]">
            <p>
              <span className="font-semibold">O.D. Miras: </span>
              {exam.keratometry.od || "—"}
            </p>
            <p>
              <span className="font-semibold">O.E. Miras: </span>
              {exam.keratometry.oe || "—"}
            </p>
          </div>
        </div>
      ),
    });
  }

  if (show("pccHabitual")) {
    blocks.push({
      id: "pccHabitual",
      node: (
        <div className="break-inside-avoid border border-black">
          <PrintHeader title="PCC (habitual)" />
          <div className="space-y-0.5 p-0.5 text-[7px]">
            <p>
              <span className="font-semibold">OR: </span>
              {exam.pccHabitual.or || "—"}
            </p>
            <p>
              <span className="font-semibold">Luz: </span>
              {exam.pccHabitual.luz || "—"}
            </p>
            <p>
              <span className="font-semibold">Filtro: </span>
              {exam.pccHabitual.filtro || "—"}
            </p>
          </div>
        </div>
      ),
    });
  }

  return blocks;
}
