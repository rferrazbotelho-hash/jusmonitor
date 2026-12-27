import { translateJuridiquesInputSchema } from "@jusmonitor/shared";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = translateJuridiquesInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_INPUT", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { technicalText, cnjNumber, clientName } = parsed.data;
    const greeting = clientName ? `Olá, ${clientName}!` : "Olá!";
    const procRef = cnjNumber ? ` (Processo nº ${cnjNumber})` : "";
    const geminiApiKey = process.env.GEMINI_API_KEY;

    if (geminiApiKey) {
      try {
        const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;

        const prompt = [
          "Você é um assistente de comunicação jurídica para advogados brasileiros.",
          "Traduza o andamento processual técnico abaixo para uma mensagem cordial, clara e objetiva para enviar ao cliente no WhatsApp.",
          "REGRAS: Nunca invente datas fatais, não prometa resultado da causa, seja fiel ao texto fornecido.",
          `Saudação sugerida: ${greeting}${procRef}`,
          `Texto técnico:\n"""${technicalText}"""`,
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
            return NextResponse.json({
              clientFriendlyMessage: text,
              keyPoints: [
                "Mensagem traduzida via Gemini para linguagem acessível ao cliente.",
                "Revise antes de enviar via WhatsApp ou Portal do Cliente.",
              ],
              usedAi: true,
              disclaimer:
                "Comunicação revisável pelo advogado. Nenhuma data fatal foi calculada por IA.",
            });
          }
        }
      } catch {
        // fallback determinístico
      }
    }

    const lower = technicalText.toLowerCase();
    const keyPoints: string[] = [];
    let plainExplanation =
      "Houve uma nova movimentação oficial no seu processo e nossa equipe jurídica já está analisando o teor integral para tomar as providências cabíveis.";

    if (lower.includes("sentença") || lower.includes("julgo")) {
      plainExplanation =
        "O(a) juiz(a) proferiu uma decisão importante (sentença) no seu processo. Estamos analisando os detalhes técnicos para definir os próximos passos estratégicos (eventuais esclarecimentos ou recurso).";
      keyPoints.push("Sentença proferida pelo juízo.");
    } else if (lower.includes("laudo") || lower.includes("pericial")) {
      plainExplanation =
        "O laudo técnico elaborado pelo perito do juízo foi juntado ao processo. Agora teremos prazo legal para analisar cada conclusão técnica e apresentar nossa manifestação.";
      keyPoints.push("Laudo pericial disponibilizado nos autos.");
    } else if (lower.includes("réplica") || lower.includes("contestação")) {
      plainExplanation =
        "A parte contrária apresentou a defesa dela e o juiz abriu prazo para respondermos (réplica), reforçando os seus argumentos e provas.";
      keyPoints.push("Fase de impugnação à defesa da parte contrária.");
    } else if (lower.includes("contrarrazões") || lower.includes("apelação")) {
      plainExplanation =
        "A outra parte recorreu da decisão anterior e o tribunal abriu prazo para apresentarmos nossa resposta (contrarrazões) defendendo a manutenção do que foi decidido.";
      keyPoints.push("Resposta a recurso apresentado pela parte contrária.");
    } else if (lower.includes("progressão") || lower.includes("remição") || lower.includes("execução")) {
      plainExplanation =
        "Houve decisão/movimentação recente no processo de execução penal. Nossa equipe já está atuando com prioridade máxima dentro do prazo legal para defender os direitos cabíveis.";
      keyPoints.push("Andamento prioritário em execução penal (SEEU).");
    } else if (lower.includes("audiência")) {
      plainExplanation =
        "Foi designada ou atualizada uma audiência no processo. Em breve confirmaremos com você a data, horário e orientações de preparação.";
      keyPoints.push("Audiência registrada na agenda do escritório.");
    } else if (lower.includes("bloqueio") || lower.includes("sisbajud") || lower.includes("liminar")) {
      plainExplanation =
        "O desembargador/juiz solicitou uma complementação documental rápida antes de decidir sobre o pedido urgente (liminar). Já estamos providenciando os documentos.";
      keyPoints.push("Pedido urgente / tutela em análise pelo tribunal.");
    }

    keyPoints.push(
      "Sem necessidade de ação imediata sua, salvo se entrarmos em contato solicitando documentos."
    );

    return NextResponse.json({
      clientFriendlyMessage: `${greeting} Atualização sobre o seu processo${procRef}:\n\n${plainExplanation}\n\nQualquer dúvida, seguimos à disposição.\nAtenciosamente, Equipe Jurídica.`,
      keyPoints,
      usedAi: false,
      disclaimer:
        "Tradução orientativa (modo seguro sem invenção de datas). Revise antes de enviar ao cliente.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "TRANSLATION_ERROR",
        message: err instanceof Error ? err.message : "Erro ao traduzir texto.",
      },
      { status: 400 }
    );
  }
}
