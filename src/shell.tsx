/* Portada y escáner en una sola página del navegador (ver atras.ts): así iOS no olvida el permiso de cámara al ir y volver.
   Cada visita se monta de cero, igual que cuando eran dos páginas; el escáner se descarga aparte, después de la portada. */
import { useEffect, useState, type ComponentType } from "react";
import InventarioNespresso from "./InventarioNespresso";
import { startShell } from "./atras";

let Scan: ComponentType | null = null;
export const loadScan = () => import("./demo/ScanDemo").then((m) => { Scan = m.default; });

export default function Shell() {
  const [page, setPage] = useState(() => startShell((p) => setPage(p)));
  const [, ready] = useState(0);
  const waiting = page.to === "scan" && !Scan;
  useEffect(() => {
    if (!waiting) return;
    let gone = false;
    // si no se puede descargar, la página suelta del escáner (el service worker puede tenerla guardada)
    loadScan().then(() => { if (!gone) ready((n) => n + 1); }, () => { if (!gone) window.location.href = "./demo/"; });
    return () => { gone = true; };
  }, [waiting]);
  if (page.to !== "scan") return <InventarioNespresso key={page.id} />;
  return Scan ? <Scan key={page.id} /> : null;
}
