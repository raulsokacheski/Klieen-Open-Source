import { LegalDocument } from '@/components/legal/LegalDocument'
import {
  klieenLegalEntityParagraph,
  klieenSupportContactPhrase,
  KLIEEN_COMPANY,
} from '@/lib/company/klieen-company'

export const metadata = {
  title: 'Política de Cookies - KLIEEN',
  description:
    'Política de Cookies do KLIEEN com detalhes sobre cookies essenciais, preferências e tecnologias locais em conformidade com a legislação brasileira.',
}

const sections = [
  {
    title: '1. O que é esta política',
    paragraphs: [
      klieenLegalEntityParagraph(),
      'Esta Política de Cookies explica como o KLIEEN utiliza cookies e tecnologias semelhantes quando você acessa páginas públicas, áreas autenticadas, recursos de agendamento e o aplicativo móvel Android (WebView).',
      'Este documento complementa a Política de Privacidade e os Termos de Uso, observando a legislação brasileira aplicável, incluindo a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018), o Marco Civil da Internet (Lei nº 12.965/2014) e normas setoriais pertinentes.',
    ],
  },
  {
    title: '2. O que são cookies e tecnologias semelhantes',
    paragraphs: [
      'Cookies são pequenos arquivos gravados no navegador (ou no WebView do aplicativo) para permitir funcionalidades técnicas, manter sessões e melhorar a experiência de uso. Também utilizamos mecanismos locais do navegador, como armazenamento local, e, no app, preferências nativas quando necessárias à operação (por exemplo, continuidade de sessão e tokens de notificação tratados conforme a Política de Privacidade).',
    ],
  },
  {
    title: '3. Como o KLIEEN usa cookies hoje',
    paragraphs: [
      'No estado atual do produto, os cookies são usados principalmente para autenticação, segurança da sessão e funcionamento correto da navegação autenticada — inclusive quando o acesso ocorre pelo aplicativo Android.',
    ],
    items: [
      'Cookies de autenticação/sessão: usados pela infraestrutura de autenticação (Supabase Auth) para manter o usuário logado com segurança no ambiente autenticado.',
      'Cookie funcional active_business_id: utilizado para lembrar qual negócio está ativo em contas com múltiplas empresas, garantindo contexto correto no dashboard.',
      'Cookies técnicos de segurança: usados para integridade da sessão, prevenção de abuso e operação segura das rotas protegidas.',
    ],
  },
  {
    title: '4. Tecnologias locais sem cookie',
    paragraphs: [
      'Algumas preferências são armazenadas no próprio navegador ou no dispositivo e não dependem de cookie HTTP tradicional. Esses dados são usados para conveniência e não para publicidade comportamental.',
    ],
    items: [
      'Preferência de tema da interface (claro/escuro).',
      'Preferências de visualização local do dashboard, como estado de compactação da barra lateral e filtros visuais do usuário.',
      'No app Android, tokens e flags técnicas relacionados a push notifications, quando o usuário concede permissão, conforme descrito na Política de Privacidade.',
    ],
  },
  {
    title: '5. Categorias e base legal',
    paragraphs: [
      'Cookies e tecnologias estritamente necessários para autenticação, segurança e prestação do serviço são tratados com base na execução do contrato, no legítimo interesse para segurança/funcionamento da plataforma e no cumprimento de obrigações legais, conforme o contexto.',
      'Quando houver funcionalidades opcionais que exijam consentimento específico, o KLIEEN poderá solicitar essa autorização de forma destacada antes da ativação.',
    ],
  },
  {
    title: '6. Cookies de marketing e rastreamento',
    paragraphs: [
      'Atualmente, o KLIEEN não depende de cookies de terceiros para publicidade comportamental como requisito de funcionamento da plataforma principal.',
      'Se isso mudar no futuro, esta política será atualizada para informar finalidades, categorias envolvidas e mecanismos de escolha disponíveis ao usuário.',
    ],
  },
  {
    title: '7. Gerenciamento pelo navegador e pelo dispositivo',
    paragraphs: [
      'Você pode bloquear ou remover cookies pelas configurações do seu navegador. No aplicativo, o gerenciamento pode depender das configurações do WebView/sistema Android e das permissões do app. A desativação de cookies essenciais pode impedir login, manutenção de sessão, troca de negócio ativo e outras funções centrais do sistema.',
      'Preferências locais (como tema) também podem ser limpas diretamente no navegador ou ao limpar dados do app, o que pode redefinir comportamentos visuais para o padrão inicial.',
    ],
  },
  {
    title: '8. Retenção e segurança',
    paragraphs: [
      'Cada cookie pode ter prazo de retenção diferente conforme sua finalidade técnica. Cookies de sessão podem expirar automaticamente e cookies funcionais podem permanecer por prazo maior para preservar continuidade do uso.',
      'Adotamos medidas técnicas e administrativas para reduzir riscos de uso indevido dessas informações, em linha com as práticas de segurança da plataforma.',
    ],
  },
  {
    title: '9. Seus direitos e contato',
    paragraphs: [
      'Nos termos da LGPD, você pode solicitar informações sobre o tratamento de dados pessoais relacionado ao uso do produto, inclusive quando envolver identificadores técnicos associados à sua conta.',
      `Para exercer direitos ou esclarecer dúvidas sobre esta política, utilize ${klieenSupportContactPhrase()}. Encarregado: ${KLIEEN_COMPANY.dpoLabel}.`,
    ],
  },
  {
    title: '10. Atualizações desta política',
    paragraphs: [
      'Esta Política de Cookies pode ser atualizada para refletir mudanças legais, técnicas ou funcionais. A versão vigente será sempre a publicada nesta página, com indicação da data de atualização.',
    ],
  },
] satisfies Array<{
  title: string
  paragraphs?: string[]
  items?: string[]
}>

export default function CookiesPolicyPage() {
  return (
    <LegalDocument
      eyebrow="Cookies e tecnologias locais"
      title="Política de Cookies"
      summary="Descrevemos aqui quais cookies e tecnologias locais o KLIEEN utiliza na web e no app Android, para quais finalidades e como isso se relaciona com autenticação, segurança e preferências de uso no Brasil."
      updatedAt="21/07/2026"
      sections={sections}
    />
  )
}
