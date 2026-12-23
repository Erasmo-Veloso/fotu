import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { InvalidPreviewImage } from "./handlers";
import { MAX_PHOTO_BYTES } from "../uploads/limits";

let activeConversions = 0;
const waiting: Array<() => void> = [];

async function acquireSlot(): Promise<() => void> {
  if (activeConversions < 2) activeConversions++;
  else {
    if (waiting.length >= 32) throw new Error("Conversão ocupada. Tente novamente.");
    await new Promise<void>((resolve, reject) => {
      const grant = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        const index = waiting.indexOf(grant);
        if (index >= 0) waiting.splice(index, 1);
        reject(new Error("Conversão ocupada. Tente novamente."));
      }, 120_000);
      waiting.push(grant);
    });
  }
  return () => {
    const next = waiting.shift();
    if (next) next();
    else activeConversions--;
  };
}

export async function convertImagePreview(input: Uint8Array, contentType: string): Promise<Buffer> {
  if (input.byteLength > MAX_PHOTO_BYTES) throw new InvalidPreviewImage("Imagem demasiado grande.");
  const release = await acquireSlot();
  const localPython = path.join(process.cwd(), "worker", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  const python = process.env.FOTU_IMAGE_PYTHON || (existsSync(localPython) ? localPython : process.platform === "win32" ? "python" : "python3");
  const script = path.join(process.cwd(), "worker", "src", "fotu_worker", "image_preview.py");
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      const child = spawn(python, [script, contentType], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
      const chunks: Buffer[] = [];
      let size = 0;
      let stopped = false;
      const timer = setTimeout(() => { stopped = true; child.kill(); }, 90_000);
      child.stdout.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 32 * 1024 * 1024) { stopped = true; child.kill(); }
        else chunks.push(chunk);
      });
      child.stderr.resume();
      child.stdin.on("error", () => {}); // A decoder may exit before consuming stdin.
      child.on("error", error => { clearTimeout(timer); reject(error); });
      child.on("close", code => {
        clearTimeout(timer);
        if (stopped) reject(new Error("A conversão excedeu os limites."));
        else if (code === 42) reject(new InvalidPreviewImage("Imagem HEIC/RAW inválida ou não suportada."));
        else if (code !== 0 || !size) reject(new Error("O serviço de conversão não está disponível."));
        else resolve(Buffer.concat(chunks));
      });
      child.stdin.end(input);
    });
  } finally { release(); }
}
