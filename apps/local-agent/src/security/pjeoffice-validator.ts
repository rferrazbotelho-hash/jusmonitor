import { maskCpfCnpj } from "@jusmonitor/shared";
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const DEFAULT_PJEOFFICE_DIR = "C:\\Program Files\\PJeOffice Pro";
export const DEFAULT_PJEOFFICE_EXE = `${DEFAULT_PJEOFFICE_DIR}\\pjeoffice-pro.exe`;
export const DEFAULT_PJEOFFICE_HEARTBEAT_URL = "http://127.0.0.1:8800/pjeOffice/";

export interface ValidatedCertificateInfo {
  holderName: string;
  documentMasked: string | null;
  issuer: string;
  validUntil: string;
  isExpired: boolean;
  hasPrivateKey: boolean;
  isIcpBrasil: boolean;
  thumbprintShort: string;
}

export interface PjeOfficeValidationReport {
  pjeOfficeInstalled: boolean;
  pjeOfficePath: string;
  pjeOfficeRunning: boolean;
  pjeOfficeEndpoint: string;
  pjeOfficeHttpStatus: number | null;
  certificatesFound: number;
  validCertificatesCount: number;
  certificates: ValidatedCertificateInfo[];
  readyForTokenA3: boolean;
  readOnlySafeMode: true;
  pinPersisted: false;
  checkedAt: string;
  notice: string;
}

function parseSubjectMetadata(subject: string): {
  holderName: string;
  documentMasked: string | null;
  isIcpBrasil: boolean;
} {
  const cnMatch = subject.match(/CN=([^,]+)/i);
  const rawCn = cnMatch ? cnMatch[1].trim() : subject.trim();
  const [namePart, docPart] = rawCn.split(":");
  const digits = (docPart || "").replace(/\D/g, "");
  const documentMasked =
    digits.length === 11 || digits.length === 14 ? maskCpfCnpj(digits) : null;
  const isIcpBrasil =
    /ICP-Brasil|RFB|e-CPF|e-CNPJ|OAB|Certisign|Serasa|Soluti|Valid|Syngular/i.test(
      subject
    );

  return {
    holderName: (namePart || rawCn).trim(),
    documentMasked,
    isIcpBrasil,
  };
}

function parseIssuerCn(issuer: string): string {
  const cnMatch = issuer.match(/CN=([^,]+)/i);
  return cnMatch ? cnMatch[1].trim() : issuer.trim().slice(0, 80);
}

/**
 * Consulta somente metadados públicos dos certificados digitais instalados no Windows CAPI
 * (Cert:\CurrentUser\My) — NUNCA lê PIN nem exporta chave privada.
 */
async function readWindowsUserCertificates(): Promise<ValidatedCertificateInfo[]> {
  if (process.platform !== "win32") return [];
  try {
    const psScript =
      "Get-ChildItem Cert:\\CurrentUser\\My | Where-Object { $_.HasPrivateKey } | Select-Object Subject, Issuer, @{N='NotAfter';E={$_.NotAfter.ToString('o')}}, HasPrivateKey, Thumbprint | ConvertTo-Json -Compress";
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", psScript],
      { timeout: 6_000 }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return [];
    const parsed = JSON.parse(trimmed) as
      | Array<{
          Subject?: string;
          Issuer?: string;
          NotAfter?: string;
          HasPrivateKey?: boolean;
          Thumbprint?: string;
        }>
      | {
          Subject?: string;
          Issuer?: string;
          NotAfter?: string;
          HasPrivateKey?: boolean;
          Thumbprint?: string;
        };

    const rows = Array.isArray(parsed) ? parsed : [parsed];
    const nowMs = Date.now();

    return rows
      .filter((r) => Boolean(r.Subject))
      .map((r) => {
        const subject = r.Subject || "";
        const issuer = r.Issuer || "";
        const meta = parseSubjectMetadata(subject);
        const validUntil = r.NotAfter || "";
        const validMs = Date.parse(validUntil);
        const isExpired = Number.isFinite(validMs) ? validMs < nowMs : false;
        return {
          holderName: meta.holderName,
          documentMasked: meta.documentMasked,
          issuer: parseIssuerCn(issuer),
          validUntil: validUntil ? validUntil.slice(0, 10) : "—",
          isExpired,
          hasPrivateKey: Boolean(r.HasPrivateKey),
          isIcpBrasil:
            meta.isIcpBrasil || /ICP-Brasil|AC\s/i.test(issuer),
          thumbprintShort: (r.Thumbprint || "").slice(0, 12),
        };
      })
      .filter((c) => c.isIcpBrasil || Boolean(c.documentMasked))
      .sort((a, b) => Number(a.isExpired) - Number(b.isExpired));
  } catch {
    return [];
  }
}

/**
 * Valida a instalação do PJeOffice Pro, testa o heartbeat oficial (127.0.0.1:8800/pjeOffice/)
 * e lista certificados ICP-Brasil válidos no Windows CAPI (somente leitura, sem PIN).
 */
export async function validatePjeOfficeProAndCertificates(): Promise<PjeOfficeValidationReport> {
  const checkedAt = new Date().toISOString();
  const pjeOfficeInstalled = existsSync(DEFAULT_PJEOFFICE_EXE);

  let pjeOfficeRunning = false;
  let pjeOfficeHttpStatus: number | null = null;

  try {
    const res = await fetch(DEFAULT_PJEOFFICE_HEARTBEAT_URL, {
      method: "GET",
      signal: AbortSignal.timeout(2_500),
    });
    pjeOfficeHttpStatus = res.status;
    pjeOfficeRunning = res.status >= 200 && res.status < 400;
  } catch {
    pjeOfficeRunning = false;
  }

  const certificates = await readWindowsUserCertificates();
  const validCertificatesCount = certificates.filter((c) => !c.isExpired && c.hasPrivateKey).length;
  const readyForTokenA3 = pjeOfficeRunning && validCertificatesCount > 0;

  let notice = "";
  if (readyForTokenA3) {
    notice = `PJeOffice Pro ATIVO (HTTP ${pjeOfficeHttpStatus} em 127.0.0.1:8800) com ${validCertificatesCount} certificado(s) ICP-Brasil válido(s) pronto(s) para autenticação nos portais dos tribunais.`;
  } else if (pjeOfficeRunning) {
    notice =
      "PJeOffice Pro ATIVO na porta 8800. Conecte seu Token A3 USB (ou instale seu certificado ICP-Brasil) para autenticar nos portais.";
  } else if (pjeOfficeInstalled) {
    notice =
      "PJeOffice Pro está instalado em C:\\Program Files\\PJeOffice Pro, mas não está em execução. Clique em 'Iniciar PJeOffice Pro' para ativar.";
  } else {
    notice =
      "PJeOffice Pro não localizado em C:\\Program Files\\PJeOffice Pro. Instale o PJeOffice Pro oficial do CNJ para assinatura/acesso A3.";
  }

  return {
    pjeOfficeInstalled,
    pjeOfficePath: DEFAULT_PJEOFFICE_EXE,
    pjeOfficeRunning,
    pjeOfficeEndpoint: DEFAULT_PJEOFFICE_HEARTBEAT_URL,
    pjeOfficeHttpStatus,
    certificatesFound: certificates.length,
    validCertificatesCount,
    certificates,
    readyForTokenA3,
    readOnlySafeMode: true,
    pinPersisted: false,
    checkedAt,
    notice,
  };
}

export function launchPjeOfficeProExecutable(): { launched: boolean; message: string } {
  if (!existsSync(DEFAULT_PJEOFFICE_EXE)) {
    return {
      launched: false,
      message: `Executável não encontrado em ${DEFAULT_PJEOFFICE_EXE}.`,
    };
  }
  spawn(DEFAULT_PJEOFFICE_EXE, [], {
    cwd: DEFAULT_PJEOFFICE_DIR,
    detached: true,
    stdio: "ignore",
  }).unref();
  return {
    launched: true,
    message: "PJeOffice Pro iniciado em segundo plano. Aguarde alguns segundos e clique em Validar novamente.",
  };
}
