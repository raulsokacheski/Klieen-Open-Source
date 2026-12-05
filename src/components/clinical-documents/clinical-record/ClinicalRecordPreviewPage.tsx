type ClinicalRecordPreviewPageProps = {
  pageNumber: number;
  visibleOnScreen: boolean;
  children: React.ReactNode;
};

/** Folha individual da pré-visualização (paginação lateral + quebra na impressão). */
export function ClinicalRecordPreviewPage({
  pageNumber,
  visibleOnScreen,
  children,
}: ClinicalRecordPreviewPageProps) {
  return (
    <div
      data-page={pageNumber}
      className={`clinical-record-page relative flex w-full flex-col overflow-x-hidden bg-white text-black ${
        visibleOnScreen ? "clinical-record-page--active" : ""
      } ${pageNumber > 1 ? "clinical-record-page-break" : ""}`}
    >
      {children}
    </div>
  );
}
