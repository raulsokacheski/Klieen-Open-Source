"use client";

import {
  BIOMICROSCOPY_FINDING_OPTIONS,
  BIOMICROSCOPY_PICKER_KEYS,
  BIOMICROSCOPY_ROWS,
  DUCTION_FINDING_OPTIONS,
  KERATOMETRY_FINDING_OPTIONS,
  OPHTHALMOSCOPY_FINDING_OPTIONS,
  OPHTHALMOSCOPY_ROWS,
  PCC_FILTRO_OPTIONS,
  PCC_LUZ_OPTIONS,
  PCC_OR_OPTIONS,
  clearOphthalmicExamSection,
  type IsntRuleAnswer,
  normalizeOphthalmicExamSections,
  type BiomicroscopyPickerKey,
  type OphthalmicExamModule,
  type OphthalmicExamSectionId,
  type OphthalmoscopyEye,
  type OphthalmoscopyTextField,
  PUPILLARY_REFLEX_COLUMNS,
} from "@/lib/clinical-documents/types/ophthalmic-exam";
import { ExamFindingCellPicker } from "@/components/clinical-documents/ophthalmic-exam/ExamFindingCellPicker";
import { IsntRuleToggle } from "@/components/clinical-documents/ophthalmic-exam/IsntRuleToggle";
import {
  IshiharaModuleFields,
  ResultMethodModuleFields,
} from "@/components/clinical-documents/ophthalmic-exam/SupplementalExamFields";
import { PupilDiameterPicker } from "@/components/clinical-documents/ophthalmic-exam/PupilDiameterPicker";
import { PupillaryReflexCellPicker } from "@/components/clinical-documents/ophthalmic-exam/PupillaryReflexCellPicker";
import { VersionsDiagramField } from "@/components/clinical-documents/ophthalmic-exam/VersionsDiagramField";
import { CoverTestFields } from "@/components/clinical-documents/ophthalmic-exam/CoverTestFields";
import { KappaHirschbergFields } from "@/components/clinical-documents/ophthalmic-exam/KappaHirschbergFields";
import { ToggleableExamBlock } from "@/components/clinical-documents/ophthalmic-exam/ToggleableExamBlock";
import {
  ExamCellInput,
  ExamCellTextarea,
  EyeRowLabel,
} from "@/components/clinical-documents/ophthalmic-exam/form-primitives";
import { EyeBadge, eyeFieldShell } from "@/components/clinical-documents/eye-ui";

type OphthalmicExamFieldsProps = {
  value: OphthalmicExamModule;
  onChange: (next: OphthalmicExamModule) => void;
  sectionsLocked?: boolean;
};

export function OphthalmicExamFields({
  value,
  onChange,
  sectionsLocked = false,
}: OphthalmicExamFieldsProps) {
  const patch = (next: OphthalmicExamModule) => onChange(next);

  const examSections = normalizeOphthalmicExamSections(value.sections);

  const setSectionEnabled = (
    id: OphthalmicExamSectionId,
    enabled: boolean,
  ) => {
    patch({
      ...value,
      sections: { ...examSections, [id]: enabled },
    });
  };

  const section = (id: OphthalmicExamSectionId) => examSections[id];

  const updateOphthalmoscopy = (
    eye: "od" | "oe",
    field: OphthalmoscopyTextField,
    text: string,
  ) => {
    patch({
      ...value,
      ophthalmoscopy: {
        ...value.ophthalmoscopy,
        [eye]: { ...value.ophthalmoscopy[eye], [field]: text },
      },
    });
  };

  const updateIsntRule = (eye: "od" | "oe", isntRule: IsntRuleAnswer) => {
    patch({
      ...value,
      ophthalmoscopy: {
        ...value.ophthalmoscopy,
        [eye]: { ...value.ophthalmoscopy[eye], isntRule },
      },
    });
  };

  const isBiomicroscopyPickerKey = (
    key: (typeof BIOMICROSCOPY_ROWS)[number]["key"],
  ): key is BiomicroscopyPickerKey =>
    (BIOMICROSCOPY_PICKER_KEYS as readonly string[]).includes(key);

  const renderOphthalmoscopyEye = (eye: "od" | "oe") => (
    <div className={`min-w-0 flex-1 space-y-1.5 ${eyeFieldShell(eye)}`}>
      <div className="flex justify-center pt-0.5">
        <EyeBadge eye={eye} size="md" />
      </div>
      <table className="w-full border-collapse text-sm">
        <tbody>
          {OPHTHALMOSCOPY_ROWS.map((row) => (
            <tr key={row.key} className="border-b border-outline-variant/25">
              <td className="w-[6.5rem] py-1 pr-2 text-xs font-medium text-on-surface-variant">
                {row.label}
              </td>
              <td className="py-1">
                <ExamFindingCellPicker
                  eye={eye}
                  title={row.label}
                  options={OPHTHALMOSCOPY_FINDING_OPTIONS[row.key]}
                  value={value.ophthalmoscopy[eye][row.key]}
                  onChange={(t) => updateOphthalmoscopy(eye, row.key, t)}
                />
              </td>
            </tr>
          ))}
          <tr className="border-b border-outline-variant/25">
            <td className="w-[6.5rem] py-1 pr-2 text-xs font-medium text-on-surface-variant">
              Regra ISNT
            </td>
            <td className="py-1">
              <IsntRuleToggle
                value={value.ophthalmoscopy[eye].isntRule}
                onChange={(isntRule) => updateIsntRule(eye, isntRule)}
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  const renderBiomicroscopyEye = (eye: "od" | "oe") => (
    <div className={`min-w-0 flex-1 space-y-1.5 ${eyeFieldShell(eye)}`}>
      <div className="flex justify-center pt-0.5">
        <EyeBadge eye={eye} size="md" />
      </div>
      <table className="w-full border-collapse text-sm">
        <tbody>
          {BIOMICROSCOPY_ROWS.map((row) => (
            <tr key={row.key} className="border-b border-outline-variant/25">
              <td className="w-[6.5rem] py-1 pr-2 text-xs font-medium text-on-surface-variant">
                {row.label}
              </td>
              <td className="py-1">
                {isBiomicroscopyPickerKey(row.key) ? (
                  <ExamFindingCellPicker
                    eye={eye}
                    title={row.label}
                    options={BIOMICROSCOPY_FINDING_OPTIONS[row.key]}
                    value={value.biomicroscopy[row.key][eye]}
                    onChange={(t) =>
                      patch({
                        ...value,
                        biomicroscopy: {
                          ...value.biomicroscopy,
                          [row.key]: {
                            ...value.biomicroscopy[row.key],
                            [eye]: t,
                          },
                        },
                      })
                    }
                  />
                ) : (
                  <ExamCellInput
                    eye={eye}
                    value={value.biomicroscopy[row.key][eye]}
                    onChange={(t) =>
                      patch({
                        ...value,
                        biomicroscopy: {
                          ...value.biomicroscopy,
                          [row.key]: {
                            ...value.biomicroscopy[row.key],
                            [eye]: t,
                          },
                        },
                      })
                    }
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      <ToggleableExamBlock
        locked={sectionsLocked}
        sectionId="ophthalmoscopy"
        title="Oftalmoscopia"
        enabled={section("ophthalmoscopy")}
        onEnabledChange={(enabled) =>
          setSectionEnabled("ophthalmoscopy", enabled)
        }
        onClear={() => patch(clearOphthalmicExamSection(value, "ophthalmoscopy"))}
      >
        <p className="border-b border-outline-variant/40 bg-surface-container-lowest px-2 py-2 text-xs text-on-surface-variant">
          Regra ISNT: espessura do anel neuroretiniano{" "}
          <span className="font-semibold text-on-surface">I &gt; S &gt; N &gt; T</span>
          (inferior, superior, nasal, temporal).
        </p>
        <div className="flex flex-col gap-4 bg-surface-container-lowest p-3 sm:flex-row">
          {renderOphthalmoscopyEye("od")}
          {renderOphthalmoscopyEye("oe")}
        </div>
      </ToggleableExamBlock>

      <ToggleableExamBlock
        locked={sectionsLocked}
        sectionId="biomicroscopy"
        title="Biomicroscopia"
        enabled={section("biomicroscopy")}
        onEnabledChange={(enabled) =>
          setSectionEnabled("biomicroscopy", enabled)
        }
        onClear={() => patch(clearOphthalmicExamSection(value, "biomicroscopy"))}
      >
        <div className="flex flex-col gap-4 bg-surface-container-lowest p-3 sm:flex-row">
          {renderBiomicroscopyEye("od")}
          {renderBiomicroscopyEye("oe")}
        </div>
      </ToggleableExamBlock>

      <div className="space-y-4">
        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="pupillaryReflexes"
          title="Reflexos pupilares"
          enabled={section("pupillaryReflexes")}
          onEnabledChange={(enabled) =>
            setSectionEnabled("pupillaryReflexes", enabled)
          }
          onClear={() =>
            patch(clearOphthalmicExamSection(value, "pupillaryReflexes"))
          }
        >
          <div className="-mx-4 overflow-x-auto overscroll-x-contain bg-surface-container-lowest px-4 py-2 sm:mx-0 sm:px-2">
            <div
              className="grid min-w-[22rem] gap-1.5 border-b border-outline-variant/40 bg-surface-container-lowest px-1.5 py-1.5 text-center text-[11px] font-semibold text-on-surface-variant sm:min-w-[28rem] sm:text-sm"
              style={{
                gridTemplateColumns: `minmax(2.75rem, auto) repeat(${PUPILLARY_REFLEX_COLUMNS.length}, minmax(0, 1fr))`,
              }}
            >
              <span />
              {PUPILLARY_REFLEX_COLUMNS.map((col) => (
                <span key={col.key}>{col.label}</span>
              ))}
            </div>
            {(["od", "oe"] as const).map((eye) => (
              <div
                key={eye}
                className="grid min-w-[22rem] items-center gap-1.5 border-b border-outline-variant/25 px-1.5 py-1.5 last:border-b-0 sm:min-w-[28rem]"
                style={{
                  gridTemplateColumns: `minmax(2.75rem, auto) repeat(${PUPILLARY_REFLEX_COLUMNS.length}, minmax(0, 1fr))`,
                }}
              >
                <EyeRowLabel eye={eye} />
                {PUPILLARY_REFLEX_COLUMNS.map((col) => {
                  const cellValue = value.pupillaryReflexes[eye][col.key];
                  const updateReflex = (t: string) =>
                    patch({
                      ...value,
                      pupillaryReflexes: {
                        ...value.pupillaryReflexes,
                        [eye]: {
                          ...value.pupillaryReflexes[eye],
                          [col.key]: t,
                        },
                      },
                    });

                  if (col.key === "diametro") {
                    return (
                      <PupilDiameterPicker
                        key={col.key}
                        value={cellValue}
                        onChange={updateReflex}
                      />
                    );
                  }

                  return (
                    <PupillaryReflexCellPicker
                      key={col.key}
                      value={cellValue}
                      onChange={updateReflex}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </ToggleableExamBlock>

        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="ductions"
          title="Duções"
          enabled={section("ductions")}
          onEnabledChange={(enabled) => setSectionEnabled("ductions", enabled)}
        onClear={() => patch(clearOphthalmicExamSection(value, "ductions"))}
        >
          <div className="space-y-2 bg-surface-container-lowest p-2">
            <div className="flex items-center gap-2 text-xs">
              <EyeBadge eye="od" />
              <div className="min-w-0 flex-1">
                <ExamFindingCellPicker
                  eye="od"
                  value={value.ductions.od}
                  onChange={(t) =>
                    patch({ ...value, ductions: { ...value.ductions, od: t } })
                  }
                  options={DUCTION_FINDING_OPTIONS}
                  title="Duções O.D."
                  widthPx={150}
                />
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <EyeBadge eye="oe" />
              <div className="min-w-0 flex-1">
                <ExamFindingCellPicker
                  eye="oe"
                  value={value.ductions.oe}
                  onChange={(t) =>
                    patch({ ...value, ductions: { ...value.ductions, oe: t } })
                  }
                  options={DUCTION_FINDING_OPTIONS}
                  title="Duções O.E."
                  widthPx={150}
                />
              </div>
            </div>
            <div className="block text-xs">
              <span className="font-semibold">Obs.</span>
              <ExamCellTextarea
                value={value.ductions.obs}
                onChange={(t) =>
                  patch({ ...value, ductions: { ...value.ductions, obs: t } })
                }
                rows={2}
              />
            </div>
          </div>
        </ToggleableExamBlock>

        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="kappaHirschberg"
          title="Kappa / Hirschberg"
          enabled={section("kappaHirschberg")}
          onEnabledChange={(enabled) =>
            setSectionEnabled("kappaHirschberg", enabled)
          }
          onClear={() =>
            patch(clearOphthalmicExamSection(value, "kappaHirschberg"))
          }
        >
          <KappaHirschbergFields
            value={value.kappaHirschberg}
            onChange={(kappaHirschberg) =>
              patch({ ...value, kappaHirschberg })
            }
          />
        </ToggleableExamBlock>
      </div>

      <ToggleableExamBlock
        locked={sectionsLocked}
        sectionId="versions"
        title="Versões"
        enabled={section("versions")}
        onEnabledChange={(enabled) => setSectionEnabled("versions", enabled)}
        onClear={() => patch(clearOphthalmicExamSection(value, "versions"))}
      >
        <div className="bg-surface-container-lowest p-2">
          <VersionsDiagramField
            diagram={value.versions.diagram}
            onChange={(diagram) =>
              patch({ ...value, versions: { ...value.versions, diagram } })
            }
            obsField={
              <label className="block text-xs">
                <span className="font-semibold">Obs.</span>
                <ExamCellTextarea
                  value={value.versions.obs}
                  onChange={(t) =>
                    patch({ ...value, versions: { ...value.versions, obs: t } })
                  }
                  rows={2}
                />
              </label>
            }
          />
        </div>
      </ToggleableExamBlock>

      <div className="space-y-4">
        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="stereopsis"
          title="Estereopsia"
          italic
          enabled={section("stereopsis")}
          onEnabledChange={(enabled) => setSectionEnabled("stereopsis", enabled)}
        onClear={() => patch(clearOphthalmicExamSection(value, "stereopsis"))}
        >
          <ResultMethodModuleFields
            title="Estereopsia"
            value={value.stereopsis}
            onChange={(stereopsis) => patch({ ...value, stereopsis })}
            hideHeader
            variant="stereopsis"
          />
        </ToggleableExamBlock>
        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="aca"
          title="AC/A"
          italic
          enabled={section("aca")}
          onEnabledChange={(enabled) => setSectionEnabled("aca", enabled)}
        onClear={() => patch(clearOphthalmicExamSection(value, "aca"))}
        >
          <ResultMethodModuleFields
            title="AC/A"
            value={value.aca}
            onChange={(aca) => patch({ ...value, aca })}
            hideHeader
            variant="aca"
          />
        </ToggleableExamBlock>
        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="ishihara"
          title="Ishihara"
          italic
          enabled={section("ishihara")}
          onEnabledChange={(enabled) => setSectionEnabled("ishihara", enabled)}
        onClear={() => patch(clearOphthalmicExamSection(value, "ishihara"))}
        >
          <IshiharaModuleFields
            value={value.ishihara}
            onChange={(ishihara) => patch({ ...value, ishihara })}
            hideHeader
          />
        </ToggleableExamBlock>
      </div>

      <div className="space-y-4">
        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="coverTest"
          title="Cover test"
          enabled={section("coverTest")}
          onEnabledChange={(enabled) => setSectionEnabled("coverTest", enabled)}
        onClear={() => patch(clearOphthalmicExamSection(value, "coverTest"))}
        >
          <CoverTestFields
            value={value.coverTest}
            onChange={(coverTest) => patch({ ...value, coverTest })}
            hideHeader
          />
        </ToggleableExamBlock>

        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="keratometry"
          title="Ceratometria"
          enabled={section("keratometry")}
          onEnabledChange={(enabled) =>
            setSectionEnabled("keratometry", enabled)
          }
          onClear={() =>
            patch(clearOphthalmicExamSection(value, "keratometry"))
          }
        >
          <div className="space-y-2 bg-surface-container-lowest p-2 text-xs">
            <div className={`block space-y-1 ${eyeFieldShell("od")}`}>
              <span className="flex items-center gap-1.5 font-semibold text-on-surface">
                <EyeBadge eye="od" />
                Miras
              </span>
              <ExamFindingCellPicker
                eye="od"
                value={value.keratometry.od}
                onChange={(t) =>
                  patch({ ...value, keratometry: { ...value.keratometry, od: t } })
                }
                options={KERATOMETRY_FINDING_OPTIONS}
                title="Ceratometria O.D."
                widthPx={168}
              />
            </div>
            <div className={`block space-y-1 ${eyeFieldShell("oe")}`}>
              <span className="flex items-center gap-1.5 font-semibold text-on-surface">
                <EyeBadge eye="oe" />
                Miras
              </span>
              <ExamFindingCellPicker
                eye="oe"
                value={value.keratometry.oe}
                onChange={(t) =>
                  patch({ ...value, keratometry: { ...value.keratometry, oe: t } })
                }
                options={KERATOMETRY_FINDING_OPTIONS}
                title="Ceratometria O.E."
                widthPx={168}
              />
            </div>
          </div>
        </ToggleableExamBlock>

        <ToggleableExamBlock
          locked={sectionsLocked}
          sectionId="pccHabitual"
          title="PCC (habitual)"
          enabled={section("pccHabitual")}
          onEnabledChange={(enabled) =>
            setSectionEnabled("pccHabitual", enabled)
          }
          onClear={() =>
            patch(clearOphthalmicExamSection(value, "pccHabitual"))
          }
        >
          <div className="space-y-2 bg-surface-container-lowest p-2 text-xs">
            <div className="block space-y-1">
              <span className="font-medium text-on-surface">OR</span>
              <ExamFindingCellPicker
                value={value.pccHabitual.or}
                onChange={(t) =>
                  patch({
                    ...value,
                    pccHabitual: { ...value.pccHabitual, or: t },
                  })
                }
                options={PCC_OR_OPTIONS}
                title="PCC — OR"
                widthPx={140}
              />
            </div>
            <div className="block space-y-1">
              <span className="font-medium text-on-surface">Luz</span>
              <ExamFindingCellPicker
                value={value.pccHabitual.luz}
                onChange={(t) =>
                  patch({
                    ...value,
                    pccHabitual: { ...value.pccHabitual, luz: t },
                  })
                }
                options={PCC_LUZ_OPTIONS}
                title="PCC — Luz"
                widthPx={140}
              />
            </div>
            <div className="block space-y-1">
              <span className="font-medium text-on-surface">Filtro</span>
              <ExamFindingCellPicker
                value={value.pccHabitual.filtro}
                onChange={(t) =>
                  patch({
                    ...value,
                    pccHabitual: { ...value.pccHabitual, filtro: t },
                  })
                }
                options={PCC_FILTRO_OPTIONS}
                title="PCC — Filtro"
                widthPx={140}
              />
            </div>
          </div>
        </ToggleableExamBlock>
      </div>
    </div>
  );
}
