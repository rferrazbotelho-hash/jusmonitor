import {
  deadlineCalculationInputSchema,
  type DeadlineAuditStep,
  type DeadlineCalculationInput,
  type DeadlineCalculationResult,
} from "@jusmonitor/shared";
import {
  addDaysIso,
  getDayOfWeekNamePt,
  getNonBusinessDayReason,
  isArt220RecessDate,
} from "./holidays.js";

/**
 * MOTOR DETERMINÍSTICO DE CÁLCULO DE PRAZOS PROCESSUAIS — JusMonitor
 *
 * REGRA INEGOCIÁVEL DE CONFORMIDADE JURÍDICA:
 * - Zero uso de IA/LLM neste módulo. 100% determinístico.
 * - Todo prazo calculado nasce obrigatoriamente com `conferido_por_humano: false`.
 * - Suporta todos os ramos da Justiça Brasileira:
 *   1. CPC_BUSINESS_DAYS (Arts. 219, 220 e 224 CPC/2015 — dias úteis + recesso 20/12 a 20/01).
 *   2. CLT_BUSINESS_DAYS (Arts. 775 e 775-A CLT — dias úteis trabalhistas + recesso 20/12 a 20/01).
 *   3. CPP_CALENDAR_DAYS (Art. 798 CPP / LEP / SEEU — dias corridos, com prorrogação de início
 *      e vencimento em dia não útil; suspensão Art. 798-A opcional, padrão desligado para réu preso/SEEU).
 */
export function calculateDeterministicDeadline(
  rawInput: DeadlineCalculationInput
): DeadlineCalculationResult {
  const input = deadlineCalculationInputSchema.parse(rawInput);
  const extraHolidays = new Set<string>(input.extraHolidays);
  const holidayCache = new Map<number, Map<string, string>>();
  const auditTrail: DeadlineAuditStep[] = [];

  const effectiveDays = input.doubleDeadline ? input.days * 2 : input.days;
  const isBusinessDayRegime =
    input.regime === "CPC_BUSINESS_DAYS" || input.regime === "CLT_BUSINESS_DAYS";
  const applyRecess = input.applyArt220Recess ?? isBusinessDayRegime;

  let recessApplied = false;

  // Passo 1: Determinar data formal de publicação / marco inicial (excluído da contagem)
  let publicationDate = input.triggerDate;
  if (input.isDjeDisponibilizacao) {
    auditTrail.push({
      date: input.triggerDate,
      dayOfWeek: getDayOfWeekNamePt(input.triggerDate),
      counted: false,
      dayNumber: null,
      reason: "Data de disponibilização no DJe/DEJT (Art. 224 §2º CPC / Lei 11.419/2006)",
    });

    let candidate = addDaysIso(input.triggerDate, 1);
    while (true) {
      const nonBusinessReason = getNonBusinessDayReason(
        candidate,
        extraHolidays,
        applyRecess,
        holidayCache
      );
      if (nonBusinessReason) {
        if (applyRecess && isArt220RecessDate(candidate)) {
          recessApplied = true;
        }
        auditTrail.push({
          date: candidate,
          dayOfWeek: getDayOfWeekNamePt(candidate),
          counted: false,
          dayNumber: null,
          reason: `Publicação postergada: ${nonBusinessReason}`,
        });
        candidate = addDaysIso(candidate, 1);
        continue;
      }
      publicationDate = candidate;
      break;
    }

    auditTrail.push({
      date: publicationDate,
      dayOfWeek: getDayOfWeekNamePt(publicationDate),
      counted: false,
      dayNumber: null,
      reason: "Data considerada de publicação formal (dia excluído da contagem)",
    });
  } else {
    auditTrail.push({
      date: publicationDate,
      dayOfWeek: getDayOfWeekNamePt(publicationDate),
      counted: false,
      dayNumber: null,
      reason: "Dia do começo / ciência ou publicação (excluído da contagem)",
    });
  }

  // Passo 2: Regimes em Dias Úteis (CPC e CLT)
  if (isBusinessDayRegime) {
    const label = input.regime === "CLT_BUSINESS_DAYS" ? "CLT" : "CPC";
    const articleRef =
      input.regime === "CLT_BUSINESS_DAYS" ? "Art. 775 CLT" : "Art. 219 CPC";

    let cursor = addDaysIso(publicationDate, 1);
    let countedDays = 0;
    let startDate: string | null = null;
    let dueDate = cursor;

    while (countedDays < effectiveDays) {
      const nonBusinessReason = getNonBusinessDayReason(
        cursor,
        extraHolidays,
        applyRecess,
        holidayCache
      );

      if (nonBusinessReason) {
        if (applyRecess && isArt220RecessDate(cursor)) {
          recessApplied = true;
        }
        auditTrail.push({
          date: cursor,
          dayOfWeek: getDayOfWeekNamePt(cursor),
          counted: false,
          dayNumber: null,
          reason: `Não contado (${label}): ${nonBusinessReason}`,
        });
      } else {
        countedDays += 1;
        if (startDate === null) {
          startDate = cursor;
        }
        dueDate = cursor;
        auditTrail.push({
          date: cursor,
          dayOfWeek: getDayOfWeekNamePt(cursor),
          counted: true,
          dayNumber: countedDays,
          reason:
            countedDays === effectiveDays
              ? `Dia útil ${countedDays}/${effectiveDays} — DATA FATAL (${articleRef})`
              : `Dia útil ${countedDays}/${effectiveDays} (${articleRef})`,
        });
      }

      cursor = addDaysIso(cursor, 1);
    }

    return {
      regime: input.regime,
      triggerDate: input.triggerDate,
      publicationDate,
      startDate: startDate ?? dueDate,
      dueDate,
      effectiveDays,
      recessApplied,
      conferido_por_humano: false,
      auditTrail,
      legalBasis:
        input.regime === "CLT_BUSINESS_DAYS"
          ? "Arts. 775 e 775-A da CLT (contagem exclusiva em dias úteis trabalhistas, com suspensão entre 20/12 e 20/01)."
          : "Arts. 219, 220 e 224 do CPC/2015 (contagem exclusiva em dias úteis, excluído o dia do começo e incluído o do vencimento).",
    };
  }

  // Passo 3: Regime CPP / LEP / SEEU (Dias Corridos — Art. 798 do CPP)
  let cursor = addDaysIso(publicationDate, 1);

  while (true) {
    const startBlockReason = getNonBusinessDayReason(
      cursor,
      extraHolidays,
      applyRecess,
      holidayCache
    );
    if (!startBlockReason) {
      break;
    }
    if (applyRecess && isArt220RecessDate(cursor)) {
      recessApplied = true;
    }
    auditTrail.push({
      date: cursor,
      dayOfWeek: getDayOfWeekNamePt(cursor),
      counted: false,
      dayNumber: null,
      reason: `Início prorrogado (Art. 798 §3º CPP): ${startBlockReason}`,
    });
    cursor = addDaysIso(cursor, 1);
  }

  const startDate = cursor;
  let countedDays = 0;
  let dueDate = startDate;

  while (countedDays < effectiveDays) {
    if (applyRecess && isArt220RecessDate(cursor)) {
      recessApplied = true;
      auditTrail.push({
        date: cursor,
        dayOfWeek: getDayOfWeekNamePt(cursor),
        counted: false,
        dayNumber: null,
        reason: "Suspensão de prazo penal (Art. 798-A CPP: 20/12 a 20/01)",
      });
      cursor = addDaysIso(cursor, 1);
      continue;
    }

    countedDays += 1;
    dueDate = cursor;

    const isLast = countedDays === effectiveDays;
    const nonBusinessOnFinal = isLast
      ? getNonBusinessDayReason(cursor, extraHolidays, applyRecess, holidayCache)
      : null;

    if (isLast && nonBusinessOnFinal) {
      auditTrail.push({
        date: cursor,
        dayOfWeek: getDayOfWeekNamePt(cursor),
        counted: true,
        dayNumber: countedDays,
        reason: `Dia corrido ${countedDays}/${effectiveDays} recai em dia não útil (${nonBusinessOnFinal}) — prorrogado ao próximo dia útil (Art. 798 §3º CPP)`,
      });

      let extended = addDaysIso(cursor, 1);
      while (true) {
        const extReason = getNonBusinessDayReason(
          extended,
          extraHolidays,
          applyRecess,
          holidayCache
        );
        if (!extReason) {
          dueDate = extended;
          auditTrail.push({
            date: extended,
            dayOfWeek: getDayOfWeekNamePt(extended),
            counted: false,
            dayNumber: countedDays,
            reason: "DATA FATAL PRORROGADA para o 1º dia útil subsequente (Art. 798 §3º CPP)",
          });
          break;
        }
        if (applyRecess && isArt220RecessDate(extended)) {
          recessApplied = true;
        }
        auditTrail.push({
          date: extended,
          dayOfWeek: getDayOfWeekNamePt(extended),
          counted: false,
          dayNumber: null,
          reason: `Prorrogação continuada (Art. 798 §3º CPP): ${extReason}`,
        });
        extended = addDaysIso(extended, 1);
      }
      break;
    }

    auditTrail.push({
      date: cursor,
      dayOfWeek: getDayOfWeekNamePt(cursor),
      counted: true,
      dayNumber: countedDays,
      reason: isLast
        ? `Dia corrido ${countedDays}/${effectiveDays} — DATA FATAL (Art. 798 CPP / LEP)`
        : `Dia corrido ${countedDays}/${effectiveDays} (Art. 798 CPP / LEP)`,
    });

    cursor = addDaysIso(cursor, 1);
  }

  return {
    regime: input.regime,
    triggerDate: input.triggerDate,
    publicationDate,
    startDate,
    dueDate,
    effectiveDays,
    recessApplied,
    conferido_por_humano: false,
    auditTrail,
    legalBasis: applyRecess
      ? "Art. 798 e Art. 798-A do CPP (dias corridos com prorrogação de início/fim em dia não útil e suspensão 20/12 a 20/01)."
      : "Art. 798 do CPP / LEP / SEEU (dias corridos contínuos, sem suspensão de recesso para execução penal/réu preso, com prorrogação de início/fim em dia não útil).",
  };
}
