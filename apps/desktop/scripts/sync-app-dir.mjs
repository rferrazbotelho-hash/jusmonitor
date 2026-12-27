import { cpSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const desktopDir = process.cwd();
const appDir = resolve(desktopDir, "app");

rmSync(resolve(appDir, "src"), { recursive: true, force: true });
rmSync(resolve(appDir, "build"), { recursive: true, force: true });
mkdirSync(resolve(appDir, "src"), { recursive: true });
mkdirSync(resolve(appDir, "build"), { recursive: true });

cpSync(resolve(desktopDir, "src"), resolve(appDir, "src"), { recursive: true });
cpSync(resolve(desktopDir, "build"), resolve(appDir, "build"), { recursive: true });

console.log(`Diretório isolado do app sincronizado em ${appDir}`);
