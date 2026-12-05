-- Política de retenção dos documentos de verificação de titularidade (purge via cron).

COMMENT ON TABLE public.business_verification_documents IS
  'Documentos enviados para comprovar titularidade/representação do CPF/CNPJ. Retenção: 7 dias após aprovação (active), 30 dias após envio (pending_verification), 90 dias após suspensão (suspended). Purge automático via /api/internal/cron/purge-verification-documents.';
