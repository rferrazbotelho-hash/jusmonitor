import {
  aiMovementClassificationSchema,
  type AiMovementClassification,
  type JudicialSystem,
} from "@jusmonitor/shared";

interface ClassifyMovementInput {
  system: JudicialSystem;
  cnjNumber: string;
  title: string;
  rawContent: string;
  geminiApiKey?: string;
  geminiModel?: string;
}

const GEMINI_RESPONSE_JSON_SCHEMA = {
  type: "OBJECT",
  properties: {
    category: {
      type: "STRING",
      enum: [
        "INTIMACAO_MANIFESTACAO",
        "SENTENCA_OU_DECISAO",
        "DESPACHO_MERO_EXPEDIENTE",
        "AUDIENCIA_DESIGNADA",
        "EXECUCAO_PENAL_INCIDENTE",
        "RECURSO_OU_CONTRARRAZOES",
        "OUTROS",
      ],
    },
    urgency: {
      type: "STRING",
      enum: ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
    },
    suggestedProceduralAct: { type: "STRING" },
    rationale: { type: "STRING" },
    literalExcerpt: { type: "STRING" },
    suggestedStatutoryDays: { type: "INTEGER", nullable: true },
    requiresHumanReview: { type: "BOOLEAN" },
  },
  required: [
    "category",
    "urgency",
    "suggestedProceduralAct",
    "rationale",
    "literalExcerpt",
    "suggestedStatutoryDays",
    "requiresHumanReview",
  ],
};

/**
 * Classifica movimentação judicial via Gemini (Structured Outputs JSON).
 *
 * REGRA INEGOCIÁVEL DE CONFORMIDADE (ZERO ALUCINAÇÃO EM PRAZOS):
 * - A IA NUNCA calcula datas finais, não informa "data fatal" e não substitui `prazo-calculator.ts`.
 * - Retorna APENAS categoria, urgência, sugestão de ato processual e citação literal do texto bruto.
 */
export async function classifyMovementWithGemini(
  input: ClassifyMovementInput
): Promise<AiMovementClassification> {
  if (!input.geminiApiKey) {
    return deterministicFallbackClassifier(input);
  }

  const model = input.geminiModel ?? "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(input.geminiApiKey)}`;

  const systemInstruction = [
    "Você é um assistente jurídico brasileiro de triagem processual do JusMonitor.",
    "REGRA ABSOLUTA: NUNCA calcule datas finais ou datas fatais de prazos.",
    "Sua única função é classificar a movimentação, avaliar urgência, sugerir o ato processual cabível",
    "e citar LITERALMENTE um trecho exato extraído do texto bruto fornecido.",
    "Retorne estritamente o JSON estruturado solicitado com requiresHumanReview = true.",
  ].join(" ");

  const userPrompt = [
    `Sistema: ${input.system}`,
    `Processo CNJ: ${input.cnjNumber}`,
    `Título da movimentação: ${input.title}`,
    `Texto bruto coletado:\n"""${input.rawContent}"""`,
  ].join("\n");

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: GEMINI_RESPONSE_JSON_SCHEMA,
        },
      }),
    });

    if (!response.ok) {
      return deterministicFallbackClassifier(input);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawJsonText) {
      return deterministicFallbackClassifier(input);
    }

    const parsed = JSON.parse(rawJsonText) as Record<string, unknown>;
    // Garante programaticamente requiresHumanReview = true
    return aiMovementClassificationSchema.parse({
      ...parsed,
      requiresHumanReview: true,
    });
  } catch {
    return deterministicFallbackClassifier(input);
  }
}

/**
 * Fallback heurístico local (sem IA) quando GEMINI_API_KEY não está configurada.
 * Mantém o contrato estrito do schema e nunca calcula datas finais.
 */
export function deterministicFallbackClassifier(
  input: Pick<ClassifyMovementInput, "system" | "title" | "rawContent">
): AiMovementClassification {
  const combined = `${input.title} ${input.rawContent}`.toLowerCase();
  const excerpt = input.rawContent.trim().slice(0, 280);

  if (
    input.system === "SEEU" ||
    combined.includes("progressão") ||
    combined.includes("remição") ||
    combined.includes("execução penal") ||
    combined.includes("agravo em execução")
  ) {
    return {
      category: "EXECUCAO_PENAL_INCIDENTE",
      urgency: "CRITICAL",
      suggestedProceduralAct:
        "Manifestar-se nos autos de execução penal / interpor Agravo em Execução (Art. 197 LEP), se cabível",
      rationale:
        "Movimentação em incidente de execução penal (SEEU/LEP), sujeita a contagem em dias corridos (Art. 798 CPP).",
      literalExcerpt: excerpt,
      suggestedStatutoryDays: 5,
      requiresHumanReview: true,
    };
  }

  if (combined.includes("sentença") || combined.includes("acórdão") || combined.includes("decisão")) {
    return {
      category: "SENTENCA_OU_DECISAO",
      urgency: "HIGH",
      suggestedProceduralAct:
        "Analisar cabimento de Embargos de Declaração (5 dias) ou recurso principal (Apelação / Agravo)",
      rationale:
        "Pronunciamento judicial com potencial conteúdo decisório identificado no texto bruto.",
      literalExcerpt: excerpt,
      suggestedStatutoryDays: 15,
      requiresHumanReview: true,
    };
  }

  if (combined.includes("contrarrazões") || combined.includes("recurso") || combined.includes("apelação")) {
    return {
      category: "RECURSO_OU_CONTRARRAZOES",
      urgency: "HIGH",
      suggestedProceduralAct: "Apresentar contrarrazões ou peça recursal tempestiva",
      rationale: "Termos recursais detectados na movimentação processual.",
      literalExcerpt: excerpt,
      suggestedStatutoryDays: 15,
      requiresHumanReview: true,
    };
  }

  if (combined.includes("audiência") || combined.includes("pauta")) {
    return {
      category: "AUDIENCIA_DESIGNADA",
      urgency: "HIGH",
      suggestedProceduralAct:
        "Registrar audiência em agenda, intimar cliente/testemunhas e preparar memoriais",
      rationale: "Designação ou alteração de audiência/pauta identificada.",
      literalExcerpt: excerpt,
      suggestedStatutoryDays: 5,
      requiresHumanReview: true,
    };
  }

  if (combined.includes("intimação") || combined.includes("manifeste") || combined.includes("réplica")) {
    return {
      category: "INTIMACAO_MANIFESTACAO",
      urgency: "MEDIUM",
      suggestedProceduralAct: "Protocolar manifestação / impugnação conforme determinação judicial",
      rationale: "Intimação ou abertura de vista para manifestação da parte.",
      literalExcerpt: excerpt,
      suggestedStatutoryDays: 15,
      requiresHumanReview: true,
    };
  }

  return {
    category: "DESPACHO_MERO_EXPEDIENTE",
    urgency: "LOW",
    suggestedProceduralAct: "Acompanhar andamento e verificar necessidade de petição simples",
    rationale: "Movimentação ordinária de acompanhamento processual sem indicativo imediato de urgência.",
    literalExcerpt: excerpt,
    suggestedStatutoryDays: null,
    requiresHumanReview: true,
  };
}
