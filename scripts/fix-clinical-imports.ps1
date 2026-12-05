$paths = @('src/components/clinical-documents', 'src/lib/clinical-documents/format')
$replacements = [ordered]@{
  '@/types/prescription' = '@/lib/clinical-documents/types/prescription'
  '@/types/clinical-record' = '@/lib/clinical-documents/types/clinical-record'
  '@/types/ophthalmic-exam' = '@/lib/clinical-documents/types/ophthalmic-exam'
  '@/types/declaration' = '@/lib/clinical-documents/types/declaration'
  '@/types/receipt' = '@/lib/clinical-documents/types/receipt'
  '@/lib/prescription-format' = '@/lib/clinical-documents/format/prescription-format'
  '@/lib/prescription-near' = '@/lib/clinical-documents/format/prescription-near'
  '@/lib/clinical-dnp-sync' = '@/lib/clinical-documents/format/clinical-dnp-sync'
  '@/lib/visual-acuity-format' = '@/lib/clinical-documents/format/visual-acuity-format'
  '@/lib/clinical-record-format' = '@/lib/clinical-documents/format/clinical-record-format'
  '@/lib/receipt-format' = '@/lib/clinical-documents/format/receipt-format'
  '@/lib/receipt-amount-words' = '@/lib/clinical-documents/format/receipt-amount-words'
  '@/lib/declaration-format' = '@/lib/clinical-documents/format/declaration-format'
  '@/lib/declaration-defaults' = '@/lib/clinical-documents/defaults/declaration-defaults'
  '@/components/DocumentExportActions' = '@/components/clinical-documents/DocumentExportActions'
  '@/components/LogoUrlField' = '@/components/clinical-documents/LogoUrlField'
  '@/components/PrescriptionTableFields' = '@/components/clinical-documents/PrescriptionTableFields'
  '@/components/NearPrescriptionFields' = '@/components/clinical-documents/NearPrescriptionFields'
  '@/components/NearAddFields' = '@/components/clinical-documents/NearAddFields'
  '@/components/VisualAcuityFields' = '@/components/clinical-documents/VisualAcuityFields'
  '@/components/VisualAcuityOptotypePicker' = '@/components/clinical-documents/VisualAcuityOptotypePicker'
  '@/components/VisualAcuityNotationPicker' = '@/components/clinical-documents/VisualAcuityNotationPicker'
  '@/components/VisualAcuityLineModifierPicker' = '@/components/clinical-documents/VisualAcuityLineModifierPicker'
  '@/components/VisualAcuityCellInput' = '@/components/clinical-documents/VisualAcuityCellInput'
  '@/components/VisualAcuitySnellenCell' = '@/components/clinical-documents/VisualAcuitySnellenCell'
  '@/components/DnpDpFields' = '@/components/clinical-documents/DnpDpFields'
  '@/components/OphthalmicExamFields' = '@/components/clinical-documents/OphthalmicExamFields'
  '@/components/OphthalmicExamPrintPage' = '@/components/clinical-documents/OphthalmicExamPrintPage'
  '@/components/PrescriptionLogo' = '@/components/clinical-documents/PrescriptionLogo'
  '@/components/RxDiopterInput' = '@/components/clinical-documents/RxDiopterInput'
  '@/components/WheelPicker' = '@/components/clinical-documents/WheelPicker'
  '@/components/WheelPickerPopover' = '@/components/clinical-documents/WheelPickerPopover'
  '@/components/DocumentHeader' = '@/components/clinical-documents/DocumentHeader'
  '@/components/DocumentPageShell' = '@/components/clinical-documents/DocumentPageShell'
  '@/components/clinical-record/' = '@/components/clinical-documents/clinical-record/'
  '@/components/ophthalmic-exam/' = '@/components/clinical-documents/ophthalmic-exam/'
  '@/components/ClinicalRecordForm' = '@/components/clinical-documents/ClinicalRecordForm'
  '@/components/ClinicalRecordPreview' = '@/components/clinical-documents/ClinicalRecordPreview'
  '@/components/PrescriptionForm' = '@/components/clinical-documents/PrescriptionForm'
  '@/components/PrescriptionPreview' = '@/components/clinical-documents/PrescriptionPreview'
  '@/components/DeclarationForm' = '@/components/clinical-documents/DeclarationForm'
  '@/components/DeclarationPreview' = '@/components/clinical-documents/DeclarationPreview'
  '@/components/ReceiptForm' = '@/components/clinical-documents/ReceiptForm'
  '@/components/ReceiptPreview' = '@/components/clinical-documents/ReceiptPreview'
}

foreach ($dir in $paths) {
  Get-ChildItem -Path $dir -Recurse -Include *.ts, *.tsx | ForEach-Object {
    $content = Get-Content $_.FullName -Raw
    $original = $content
    foreach ($k in $replacements.Keys) {
      $content = $content.Replace($k, $replacements[$k])
    }
    if ($content -ne $original) {
      Set-Content -Path $_.FullName -Value $content -NoNewline
      Write-Host "Updated $($_.FullName)"
    }
  }
}
