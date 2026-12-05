import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  BookOpen,
  CircleGauge,
  ClipboardList,
  FileSearch,
  Gauge,
  Glasses,
  Image,
  LayoutTemplate,
  ListChecks,
  MapPin,
  Microscope,
  Ruler,
  ScanEye,
  ScanSearch,
  UserRound,
} from "lucide-react";
import type { ClinicalRecordSectionId } from "@/lib/clinical-documents/types/clinical-record";

export const CLINICAL_PAPER_FORMAT_ICON = LayoutTemplate;

export const CLINICAL_RECORD_SECTION_ICONS: Record<
  ClinicalRecordSectionId,
  LucideIcon
> = {
  header: BadgeCheck,
  logo: Image,
  patient: UserRound,
  anamnesis: ClipboardList,
  visualAcuity: ScanSearch,
  dnpDp: Ruler,
  retinoscopy: ScanEye,
  refraction: Glasses,
  diagnosis: FileSearch,
  finalRx: CircleGauge,
  ophthalmicExam: Microscope,
  iop: Gauge,
  conduct: ListChecks,
  footer: MapPin,
};

/** Ícones dos blocos longe/perto (acuidade, refração, RX). */
export const CLINICAL_DISTANCE_ICONS = {
  far: ScanSearch,
  near: BookOpen,
} as const;

/** @deprecated Use CLINICAL_DISTANCE_ICONS */
export const VISUAL_ACUITY_DISTANCE_ICONS = CLINICAL_DISTANCE_ICONS;
