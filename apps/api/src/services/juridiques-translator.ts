export interface JuridiquesTranslationResult {
  clientFriendlyMessage: string;
  keyPoints: string[];
  usedAi: boolean;
  disclaimer: string;
}

/**
 * Tradutor de "Juridiquês" para linguagem clara ao cliente (inspirado no Astrea/Jux),
 * preservando a regra de ZERO alucinação de datas e transparência processual.
 */
export async function translateJuridiquesForClient(params: {
  technicalText: string;
  cnjNumber?: string;
  clientName?: string;
  geminiApiKey?: string;
  geminiModel?: string;
}): Promise<JuridiquesTranslationResult> {
  const greeting = params.clientName ? `Olá, ${params.clientName}!` : "Olá!";
  const procRef = params.cnjNumber ? ` (Processo nº ${params.cnjNumber})` : "";

  if (params.geminiApiKey) {
    try {
      const model = params.geminiModel ?? "gemini-2.5-flash";
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(params.geminiApiKey)}`;

      const prompt = [
        "Você é um assistente de comunicação jurídica para advogados brasileiros.",
        "Traduza o andamento processual técnico abaixo para uma mensagem cordial, clara e objetiva para enviar ao cliente no WhatsApp.",
        "REGRAS: Nunca invente datas fatais, não prometa resultado da causa, seja fiel ao texto fornecido.",
        `Saudação sugerida: ${greeting}${procRef}`,
        `Texto técnico:\n"""${params.technicalText}"""`,
      ].join("\n");

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2 },
        }),
        signal: AbortSignal.timeout(10_000),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return {
            clientFriendlyMessage: text,
            keyPoints: [
              "Mensagem traduzida via Gemini para linguagem acessível ao cliente.",
              "Revise antes de enviar via WhatsApp ou Portal do Cliente.",
            ],
            usedAi: true,
            disclaimer:
              "Comunicação revisável pelo advogado. Nenhuma data fatal foi calculada por IA.",
          };
        }
      }
    } catch {
      // fallback determinístico abaixo
    }
  }

  // Fallback determinístico baseado em glossário processual brasileiro
  const lower = params.technicalText.toLowerCase();
  const points: string[] = [];
  let plainExplanation =
    "Houve uma nova movimentação oficial no seu processo e nossa equipe jurídica já está analisando o teor integral para tomar as providências cabíveis.";

  if (lower.includes("sentença") || lower.includes("julgo")) {
    plainExplanation =
      "O(a) juiz(a) proferiu uma decisão importante (sentença) no seu processo. Estamos analisando os detalhes técnicos para definir os próximos passos estratégicos (eventuais esclarecimentos ou recurso).";
    points.push("Sentença proferida pelo juízo.");
  } else if (lower.includes("laudo") || lower.includes("pericial")) {
    plainExplanation =
      "O laudo técnico elaborado pelo perito do juízo foi juntado ao processo. Agora teremos prazo legal para analisar cada conclusão técnica e apresentar nossa manifestação.";
    points.push("Laudo pericial disponibilizado nos autos.");
  } else if (lower.includes("réplica") || lower.includes("contestação")) {
    plainExplanation =
      "A parte contrária apresentou a defesa dela e o juiz abriu prazo para respondermos (réplica), reforçando os seus argumentos e provas.";
    points.push("Fase de impugnação à defesa da parte contrária.");
  } else if (lower.includes("contrarrazões") || lower.includes("apelação")) {
    plainExplanation =
      "A outra parte recorreu da decisão anterior e o tribunal abriu prazo para apresentarmos nossa resposta (contrarrazões) defendendo a manutenção do que foi decidido.";
    points.push("Resposta a recurso apresentado pela parte contrária.");
  } else if (lower.includes("progressão") || lower.includes("remição") || lower.includes("execução")) {
    plainExplanation =
      "Houve decisão/movimentação recente no processo de execução penal. Nossa equipe já está atuando com prioridade máxima dentro do prazo legal para defender os direitos cabíveis.";
    points.push("Andamento prioritário em execução penal (SEEU).");
  } else if (lower.includes("audiência")) {
    plainExplanation =
      "Foi designada ou atualizada uma audiência no processo. Em breve confirmaremos com você a data, horário e orientações de preparação.";
    points.push("Audiência registrada na agenda do escritório.");
  } else if (lower.includes("bloqueio") || lower.includes("sisbajud") || lower.includes("liminar")) {
    plainExplanation =
      "O desembargador/juiz solicitou uma complementação documental rápida antes de decidir sobre o pedido urgente (liminar). Já estamos providenciando os documentos.";
    points.push("Pedido urgente / tutela em análise pelo tribunal.");
  }

  points.push("Sem necessidade de ação imediata sua, salvo se entrarmos em contato solicitando documentos.");

  return {
    clientFriendlyMessage: `${greeting} Atualização sobre o seu processo${procRef}:\n\n${plainExplanation}\n\nQualquer dúvida, seguimos à disposição.\nAtenciosamente, Equipe Jurídica.`,
    keyPoints: points,
    usedAi: false,
    disclaimer:
      "Tradução orientativa (modo local). Revise a mensagem antes de enviar ao cliente.",
  };
}
