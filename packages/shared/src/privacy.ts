/**
 * Utilitários de privacidade e conformidade LGPD (Lei 13.709/2018).
 * Evita exposição indevida de CPF/CNPJ/telefones completos em logs e relatórios públicos.
 */

export function maskCpfCnpj(doc: string | null | undefined): string {
  if (!doc) return "";
  const digits = doc.replace(/\D/g, "");
  if (digits.length === 11) {
    return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  }
  if (digits.length === 14) {
    return `**.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-**`;
  }
  if (doc.length <= 4) return "****";
  return `${doc.slice(0, 2)}***${doc.slice(-2)}`;
}

export function maskPhoneBr(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return "****";
  return `(${digits.slice(0, 2)}) *****-${digits.slice(-4)}`;
}

export function normalizeWhatsappDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  return `55${digits}`;
}
