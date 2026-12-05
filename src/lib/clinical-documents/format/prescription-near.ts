import type { EyeRow, NearAdd, PrescriptionTable } from "@/lib/clinical-documents/types/prescription";
import { emptyNearAdd } from "@/lib/clinical-documents/types/prescription";

type LegacyNearAddShape = {
  od?: string;
  oe?: string;
  ao?: string;
  separateEyes?: boolean;
};

function hasNearSpherical(nearEye: EyeRow): boolean {
  return Boolean(nearEye.spherical.trim());
}

function eyeRowHasDegree(row: EyeRow): boolean {
  return [row.spherical, row.cylindrical, row.axis].some((v) => v.trim() !== "");
}

/** Tabela de grau (esférico/cilíndrico/eixo) com pelo menos um valor. */
export function prescriptionTableHasDegree(table: PrescriptionTable): boolean {
  return eyeRowHasDegree(table.od) || eyeRowHasDegree(table.oe);
}

/** ADD com pelo menos um valor preenchido (AO ou OD/OE). */
export function nearAddHasValue(add: NearAdd): boolean {
  if (add.separateEyes) {
    return [add.od, add.oe].some((v) => v.trim() !== "");
  }
  return [add.ao, add.od, add.oe].some((v) => v.trim() !== "");
}

/**
 * Se a seção "Para perto" deve aparecer na receita/impressão.
 * Sem ADD escrita (modo add) ou sem grau na tabela (modo table) → some.
 */
export function prescriptionHasNearSection(payload: {
  nearMode?: string;
  glassesOnlyForNear?: boolean;
  near?: PrescriptionTable;
  nearAdd?: LegacyNearAddShape;
  nearDd?: LegacyNearAddShape;
}): boolean {
  const mode = resolveEffectiveNearMode(payload);
  if (mode === "add") {
    return nearAddHasValue(resolveNearAdd(payload));
  }
  if (!payload.near) return false;
  return prescriptionTableHasDegree(payload.near);
}

/** Cilíndrico e eixo de perto só vêm de longe quando o esférico de perto está preenchido. */
export function syncEyeCylinderAxisFromFar(
  nearEye: EyeRow,
  farEye: EyeRow,
): EyeRow {
  if (!hasNearSpherical(nearEye)) {
    return {
      ...nearEye,
      cylindrical: "",
      axis: "",
    };
  }

  return {
    ...nearEye,
    cylindrical: farEye.cylindrical,
    axis: farEye.axis,
  };
}

export function syncNearCylinderAxisFromFar(
  near: PrescriptionTable,
  far: PrescriptionTable,
): PrescriptionTable {
  return {
    od: syncEyeCylinderAxisFromFar(near.od, far.od),
    oe: syncEyeCylinderAxisFromFar(near.oe, far.oe),
  };
}

export type NearVisionModeResolved = "table" | "add";

export function resolveGlassesOnlyForNear(
  payload: { glassesOnlyForNear?: boolean },
): boolean {
  return Boolean(payload.glassesOnlyForNear);
}

/** Aceita modo legado `dd` salvo em prescrições antigas. */
export function resolveNearMode(
  mode: string | undefined,
): NearVisionModeResolved {
  if (mode === "add" || mode === "dd") return "add";
  return "table";
}

/**
 * Modo efetivo de perto: ADD fica indisponível em óculos somente para perto.
 */
export function resolveEffectiveNearMode(payload: {
  nearMode?: string;
  glassesOnlyForNear?: boolean;
}): NearVisionModeResolved {
  if (resolveGlassesOnlyForNear(payload)) return "table";
  return resolveNearMode(payload.nearMode);
}

export function resolveNearAdd(payload: {
  nearAdd?: LegacyNearAddShape;
  nearDd?: LegacyNearAddShape;
}): NearAdd {
  const raw = payload.nearAdd ?? payload.nearDd;
  if (!raw) return emptyNearAdd();

  if ("ao" in raw || "separateEyes" in raw) {
    return {
      separateEyes: raw.separateEyes ?? false,
      ao: raw.ao ?? "",
      od: raw.od ?? "",
      oe: raw.oe ?? "",
    };
  }

  const od = raw.od ?? "";
  const oe = raw.oe ?? "";

  if (od && oe && od !== oe) {
    return { separateEyes: true, ao: od, od, oe };
  }

  const unified = od || oe;
  return { separateEyes: false, ao: unified, od: unified, oe: unified };
}
