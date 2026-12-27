import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const desktopDir = process.cwd();
const repoRoot = resolve(desktopDir, "..", "..");
const webDir = resolve(repoRoot, "apps", "web");
const sharedDir = resolve(repoRoot, "packages", "shared");
const stagingWebServer = resolve(desktopDir, "staging", "web-server");

console.log("[1/3] Compilando @jusmonitor/shared...");
execSync("npm.cmd run build", { cwd: sharedDir, stdio: "inherit" });

console.log("[2/3] Compilando @jusmonitor/web em modo standalone para Desktop...");
execSync("npm.cmd run build", {
  cwd: webDir,
  stdio: "inherit",
  env: { ...process.env, DESKTOP_STANDALONE: "true" },
});

const standaloneDir = resolve(webDir, ".next", "standalone");
const staticDir = resolve(webDir, ".next", "static");

if (!existsSync(standaloneDir)) {
  throw new Error(`Diretório standalone não encontrado em ${standaloneDir}`);
}

console.log("[3/3] Montando staging/web-server (dereferenciando symlinks para Windows)...");
rmSync(stagingWebServer, { recursive: true, force: true });
mkdirSync(stagingWebServer, { recursive: true });

// Copia standalone resolvendo symlinks de workspace
cpSync(standaloneDir, stagingWebServer, {
  recursive: true,
  dereference: true,
});

// Copia .next/static para o local exato esperado pelo server.js
const targetWebNextStatic = existsSync(resolve(stagingWebServer, "apps", "web", "server.js"))
  ? resolve(stagingWebServer, "apps", "web", ".next", "static")
  : resolve(stagingWebServer, ".next", "static");

mkdirSync(targetWebNextStatic, { recursive: true });
cpSync(staticDir, targetWebNextStatic, { recursive: true, dereference: true });

const publicDir = resolve(webDir, "public");
if (existsSync(publicDir)) {
  const targetPublic = existsSync(resolve(stagingWebServer, "apps", "web", "server.js"))
    ? resolve(stagingWebServer, "apps", "web", "public")
    : resolve(stagingWebServer, "public");
  cpSync(publicDir, targetPublic, { recursive: true, dereference: true });
}

console.log(`Bundle desktop standalone pronto em: ${stagingWebServer}`);
