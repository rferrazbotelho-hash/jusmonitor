import type { BrazilianUf } from "@jusmonitor/shared";

export interface DocumentTemplate {
  id: string;
  group: "CONTRATOS" | "CLIENTES";
  category: "CONTRATO" | "PROCURACAO" | "COMPROVANTE" | "PETICAO" | "OUTRO";
  title: string;
  subtitle: string;
  aboutSummary: string;
  buildContent: (vars: {
    oabLabel: string;
    oabUf: BrazilianUf | "";
    lawyerName: string;
    clientName: string;
    clientDoc: string;
    cnjNumber: string;
    todayBr: string;
  }) => string;
}

export const LEGAL_DOCUMENT_TEMPLATES: ReadonlyArray<DocumentTemplate> = [
  // ==========================================================
  // MODELOS DE CONTRATOS
  // ==========================================================
  {
    id: "tpl-contrato-honorarios-geral",
    group: "CONTRATOS",
    category: "CONTRATO",
    title: "Contrato de Prestação de Serviços Advocatícios e Honorários",
    subtitle: "Honorários fixos/parcelados + cláusula de mandato e foro",
    aboutSummary: "Contrato padrão de honorários advocatícios para atuação judicial e consultiva.",
    buildContent: (v) => `CONTRATO DE PRESTAÇÃO DE SERVIÇOS ADVOCATÍCIOS E HONORÁRIOS

CONTRATANTE (CLIENTE): ${v.clientName}, inscrito(a) no CPF/CNPJ sob o nº ${v.clientDoc}.
CONTRATADO(A) (ADVOGADO): ${v.lawyerName}, inscrito(a) na ${v.oabLabel}.
PROCESSO VINCULADO: ${v.cnjNumber || "A distribuir / Consultoria Geral"}.

CLÁUSULA 1ª — DO OBJETO
O presente contrato tem por objeto a prestação de serviços advocatícios pelo(a) CONTRATADO(A) na defesa dos interesses do(a) CONTRATANTE no processo/demanda acima identificado(a), abrangendo elaboração de peças, acompanhamento processual em modo seguro e representação em audiências.

CLÁUSULA 2ª — DOS HONORÁRIOS ADVOCATÍCIOS
Pelos serviços ora contratados, o(a) CONTRATANTE pagará ao(à) CONTRATADO(A) o valor acordado de R$ ____________ (______________________), mediante Pix/transferência bancária ou boleto, sem prejuízo dos honorários de sucumbência, que pertencem exclusivamente ao(à) advogado(a) nos termos do art. 23 da Lei nº 8.906/1994 (Estatuto da OAB).

CLÁUSULA 3ª — DAS CUSTAS E DESPESAS PROCESSUAIS
Todas as despesas judiciais, custas, emolumentos, perícias, cópias e diligências correrão por conta exclusiva do(a) CONTRATANTE.

CLÁUSULA 4ª — DA NATUREZA DA OBRIGAÇÃO
A atividade advocatícia constitui obrigação de meio, e não de resultado, comprometendo-se o(a) CONTRATADO(A) a atuar com zelo, técnica e observância rigorosa dos prazos processuais.

CLÁUSULA 5ª — DO FORO
Fica eleito o foro da comarca da seccional ${v.oabUf || "competente"} para dirimir quaisquer dúvidas oriundas deste instrumento.

Local e data: ________________________, ${v.todayBr}.

_______________________________________________
CONTRATANTE: ${v.clientName} (${v.clientDoc})

_______________________________________________
CONTRATADO(A): ${v.lawyerName} — ${v.oabLabel}`,
  },
  {
    id: "tpl-contrato-ad-exitum",
    group: "CONTRATOS",
    category: "CONTRATO",
    title: "Contrato de Honorários Ad Exitum (Êxito / Quota Litis)",
    subtitle: "Ideal para demandas trabalhistas, previdenciárias e indenizatórias",
    aboutSummary: "Contrato de honorários vinculados ao êxito da demanda (percentual sobre proveito econômico).",
    buildContent: (v) => `CONTRATO DE HONORÁRIOS ADVOCATÍCIOS COM CLÁUSULA AD EXITUM

CONTRATANTE: ${v.clientName}, CPF/CNPJ nº ${v.clientDoc}.
CONTRATADO(A): ${v.lawyerName}, ${v.oabLabel}.
PROCESSO: ${v.cnjNumber || "A distribuir"}.

1. OBJETO: Atuação judicial completa na demanda proposta/defendida em favor do(a) CONTRATANTE até decisão transitada em julgado.
2. HONORÁRIOS DE ÊXITO: Em caso de procedência total, parcial ou acordo judicial/extrajudicial, o(a) CONTRATANTE pagará o percentual de ____% (_______ por cento) sobre o valor bruto auferido, respeitados os limites éticos do Código de Ética e Disciplina da OAB.
3. REVOGAÇÃO IMOTIVADA: Em caso de revogação do mandato sem justa causa ou acordo direto sem a participação do(a) CONTRATADO(A), serão devidos os honorários proporcionais ao trabalho já desempenhado.
4. SUCUMBÊNCIA: Os honorários sucumbenciais pertencem integralmente ao(à) CONTRATADO(A) (Art. 85 CPC e Art. 23 Lei 8.906/94).

Data: ${v.todayBr}.

_______________________________________________
${v.clientName} (CONTRATANTE)

_______________________________________________
${v.lawyerName} — ${v.oabLabel}`,
  },
  {
    id: "tpl-contrato-retainer-mensal",
    group: "CONTRATOS",
    category: "CONTRATO",
    title: "Contrato de Consultoria Jurídica Mensal (Partido / Retainer PJ)",
    subtitle: "Atendimento recorrente empresarial com valor fixo mensal",
    aboutSummary: "Contrato de assessoria jurídica preventiva e contenciosa mensal para empresas.",
    buildContent: (v) => `CONTRATO DE ASSESSORIA E CONSULTORIA JURÍDICA MENSAL

CONTRATANTE: ${v.clientName}, CNPJ/CPF nº ${v.clientDoc}.
CONTRATADO(A): ${v.lawyerName}, ${v.oabLabel}.

1. ESCOPO MENSAL: Consultoria jurídica preventiva, revisão contratual, emissão de pareceres e monitoramento de processos vinculados à empresa CONTRATANTE.
2. REMUNERAÇÃO: Mensalidade fixa de R$ ____________ com vencimento todo dia ____ de cada mês, reajustada anualmente pelo IPCA.
3. CONFIDENCIALIDADE E LGPD: As partes obrigam-se ao sigilo absoluto de dados comerciais e pessoais tratados na execução deste contrato, nos termos da Lei nº 13.709/2018 (LGPD).
4. VIGÊNCIA: Prazo de 12 (doze) meses, renovável automaticamente, podendo ser rescindido mediante aviso prévio de 30 (trinta) dias.

Data: ${v.todayBr}.

_______________________________________________
${v.clientName}

_______________________________________________
${v.lawyerName} — ${v.oabLabel}`,
  },
  {
    id: "tpl-distrato-honorarios",
    group: "CONTRATOS",
    category: "CONTRATO",
    title: "Termo de Distrato e Quitação de Serviços Advocatícios",
    subtitle: "Encerramento formal de mandato com quitação e renúncia organizada",
    aboutSummary: "Instrumento de rescisão amigável de contrato de honorários e prestação de contas.",
    buildContent: (v) => `TERMO DE DISTRATO DE CONTRATO DE SERVIÇOS ADVOCATÍCIOS

PARTES: ${v.clientName} (${v.clientDoc}) e ${v.lawyerName} (${v.oabLabel}).
PROCESSO: ${v.cnjNumber || "Geral"}.

As partes resolvem, de comum acordo, rescindir o contrato de prestação de serviços advocatícios anteriormente firmado, dando-se mútua e geral quitação quanto aos atos praticados até a presente data. O(A) CONTRATANTE declara estar ciente da necessidade de constituição de novo(a) patrono(a) no prazo legal de 10 dias (Art. 112 CPC).

Data: ${v.todayBr}.

_______________________________________________
${v.clientName}

_______________________________________________
${v.lawyerName} — ${v.oabLabel}`,
  },

  // ==========================================================
  // MODELOS DE DOCUMENTOS PARA CLIENTES
  // ==========================================================
  {
    id: "tpl-cliente-procuracao",
    group: "CLIENTES",
    category: "PROCURACAO",
    title: "Procuração Ad Judicia et Extra (Art. 105 CPC)",
    subtitle: "Outorga de poderes gerais para o foro e poderes especiais",
    aboutSummary: "Procuração judicial e extrajudicial pronta para assinatura do cliente.",
    buildContent: (v) => `PROCURAÇÃO AD JUDICIA ET EXTRA

OUTORGANTE: ${v.clientName}, inscrito(a) no CPF/CNPJ sob o nº ${v.clientDoc}, residente e domiciliado(a) em ____________________________________________.

OUTORGADO(A): ${v.lawyerName}, advogado(a), inscrito(a) na ${v.oabLabel}, com endereço profissional em ____________________________________________.

PODERES: Pelo presente instrumento particular de procuração, o(a) OUTORGANTE nomeia e constitui o(a) OUTORGADO(A) seu(sua) bastante procurador(a), conferindo-lhe os poderes da cláusula "ad judicia et extra", para o foro em geral, em qualquer Juízo, Instância ou Tribunal (PJe, eproc, e-SAJ, PROJUDI, JPE, SEEU), bem como poderes especiais para receber citação, confessar, reconhecer a procedência do pedido, transigir, desistir, renunciar ao direito sobre o qual se funda a ação, receber, dar quitação, firmar compromisso e assinar declaração de hipossuficiência econômica (Art. 105 do CPC), podendo ainda substabelecer com ou sem reserva de poderes.

PROCESSO DE REFERÊNCIA: ${v.cnjNumber || "Demanda judicial/extrajudicial"}.

Local e data: ________________________, ${v.todayBr}.

_______________________________________________
${v.clientName} — CPF/CNPJ: ${v.clientDoc}`,
  },
  {
    id: "tpl-cliente-hipossuficiencia",
    group: "CLIENTES",
    category: "COMPROVANTE",
    title: "Declaração de Hipossuficiência Econômica (Justiça Gratuita)",
    subtitle: "Requerimento de gratuidade da justiça conforme Arts. 98 e 99 CPC",
    aboutSummary: "Declaração assinada pelo cliente para pedido de gratuidade da justiça.",
    buildContent: (v) => `DECLARAÇÃO DE HIPOSSUFICIÊNCIA ECONÔMICA (JUSTIÇA GRATUITA)

Eu, ${v.clientName}, inscrito(a) no CPF sob o nº ${v.clientDoc}, DECLARO, sob as penas da lei e para os devidos fins de direito (Arts. 98 e 99, §3º, do Código de Processo Civil e Lei nº 7.115/1983), que não disponho de recursos financeiros suficientes para arcar com o pagamento das custas processuais, despesas judiciais e honorários advocatícios sem prejuízo do sustento próprio e de minha família.

Requeiro, assim, a concessão dos benefícios da Gratuidade da Justiça no processo nº ${v.cnjNumber || "a ser distribuído"}, sob o patrocínio de ${v.lawyerName} (${v.oabLabel}).

Por ser expressão da verdade, firmo a presente declaração.

Local e data: ________________________, ${v.todayBr}.

_______________________________________________
${v.clientName} — CPF: ${v.clientDoc}`,
  },
  {
    id: "tpl-cliente-termo-lgpd",
    group: "CLIENTES",
    category: "OUTRO",
    title: "Termo de Ciência e Consentimento LGPD para Clientes",
    subtitle: "Conformidade com a Lei Geral de Proteção de Dados (Lei 13.709/2018)",
    aboutSummary: "Termo autorizando o tratamento seguro de documentos pessoais e dados processuais.",
    buildContent: (v) => `TERMO DE CIÊNCIA E CONSENTIMENTO PARA TRATAMENTO DE DADOS (LGPD)

TITULAR DOS DADOS: ${v.clientName} — CPF/CNPJ: ${v.clientDoc}.
CONTROLADOR(A): ${v.lawyerName} — ${v.oabLabel}.

Declaro ciência e autorizo o tratamento de meus dados pessoais e documentos fornecidos exclusivamente para o exercício regular de direitos em processos judiciais, administrativos ou arbitrais (Art. 7º, VI, da Lei nº 13.709/2018 — LGPD), incluindo o processo nº ${v.cnjNumber || "em atendimento"}.

O escritório compromete-se a adotar medidas técnicas de segurança, sigilo profissional e guarda responsável dos arquivos.

Data: ${v.todayBr}.

_______________________________________________
${v.clientName}`,
  },
  {
    id: "tpl-cliente-recibo-honorarios",
    group: "CLIENTES",
    category: "COMPROVANTE",
    title: "Recibo de Pagamento de Honorários / Custas",
    subtitle: "Comprovante formal para entrega ao cliente",
    aboutSummary: "Recibo de honorários advocatícios ou reembolso de custas processuais.",
    buildContent: (v) => `RECIBO DE HONORÁRIOS ADVOCATÍCIOS

Recebi de ${v.clientName} (CPF/CNPJ: ${v.clientDoc}) a importância de R$ ____________ (________________________________________), referente a honorários advocatícios / custas processuais do processo nº ${v.cnjNumber || "consultoria jurídica"}.

Para maior clareza, firmo o presente recibo dando plena quitação do valor acima descrito.

Local e data: ________________________, ${v.todayBr}.

_______________________________________________
${v.lawyerName} — ${v.oabLabel}`,
  },
  {
    id: "tpl-cliente-checklist-docs",
    group: "CLIENTES",
    category: "OUTRO",
    title: "Checklist de Documentos Iniciais para o Cliente",
    subtitle: "Lista prática para enviar ao cliente via WhatsApp ou PDF",
    aboutSummary: "Relação de documentos necessários para protocolar a ação judicial.",
    buildContent: (v) => `CHECKLIST DE DOCUMENTOS NECESSÁRIOS — ${v.oabLabel}

Prezado(a) ${v.clientName},
Para agilizar o andamento do seu caso (${v.cnjNumber || "novo protocolo"}), por favor envie os documentos abaixo em foto nítida ou PDF:

[ ] Documento de identidade com foto (RG ou CNH) e CPF (ou Contrato Social/CNPJ)
[ ] Comprovante de residência atualizado (últimos 90 dias)
[ ] Procuração Ad Judicia assinada (modelo enviado em anexo)
[ ] Contratos, recibos, notas fiscais ou comprovantes relacionados ao caso
[ ] Prints de conversas, e-mails ou protocolos de atendimento
[ ] Últimos 3 contracheques ou comprovante de renda (caso solicite Justiça Gratuita)

Responsável: ${v.lawyerName} (${v.oabLabel})
Data: ${v.todayBr}`,
  },
];
