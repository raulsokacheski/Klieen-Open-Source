import type { LucideIcon } from "lucide-react";
import {
  Aperture,
  Binoculars,
  CircleDot,
  Compass,
  Contrast,
  Eye,
  Focus,
  Layers,
  Move3d,
  Palette,
  Scan,
  Target,
} from "lucide-react";
import type { OphthalmicExamSectionId } from "@/lib/clinical-documents/types/ophthalmic-exam";

export const OPHTHALMIC_EXAM_SECTION_ICONS: Record<
  OphthalmicExamSectionId,
  LucideIcon
> = {
  ophthalmoscopy: Scan,
  biomicroscopy: Layers,
  pupillaryReflexes: CircleDot,
  ductions: Move3d,
  kappaHirschberg: Focus,
  versions: Compass,
  stereopsis: Binoculars,
  aca: Target,
  ishihara: Palette,
  coverTest: Eye,
  keratometry: Aperture,
  pccHabitual: Contrast,
};
