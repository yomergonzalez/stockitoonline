/* «Cuéntanos un problema» (Yomer, 26 dic 2026): lo que se escribe en la Ayuda va al worker (tabla avisos) con los datos
   justos del móvil, los mismos que se enseñan antes de enviar. Solo los móviles de Yomer (OWNERS en el worker) pueden leerlos. */
import { CODES_API } from "../demo/scanLogic";

export const MAX_TEXT = 1000;
export type Info = { app?: string; os?: string; installed?: boolean; width?: number };
export type Aviso = { id: number; created_at: string; text: string; nick: string; app: string; os: string; installed: number; width: number };

const OS: Record<string, string> = { ios: "iPhone", android: "Android", desktop: "Ordenador" };
/** Lo mismo que se envía, dicho en una línea: se enseña antes de enviar y en la lista de Yomer. */
export const infoLine = (i: Info | Aviso) =>
  [OS[i.os || ""] || "Otro móvil", i.installed ? "app instalada" : "en el navegador", i.width ? `pantalla de ${i.width}` : "", i.app ? `versión ${i.app}` : ""].filter(Boolean).join(" · ");

const post = async (path: string, body: object) => {
  const res = await fetch(CODES_API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!data?.ok) throw Object.assign(new Error(data?.error || "Error"), { status: res.status });
  return data;
};
export const sendProblem = (device: string, nick: string, text: string, info: Info) => post("/avisos", { device, nick, text, ...info });
export const listProblems = async (device: string): Promise<Aviso[]> => (await post("/avisos/lista", { device })).items;
export const closeProblem = (device: string, id: number) => post("/avisos/hecho", { device, id });
