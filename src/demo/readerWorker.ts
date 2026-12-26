// @ts-nocheck
/* Segundo hilo del escáner: los lectores propios lentos (ownReaders.ts) sin frenar la cámara ni los demás lectores */
import { OWN } from "./ownReaders";

self.onmessage = ({ data: { id, step, img, eans } }) => {
  let code = null;
  try { code = OWN[step](img, eans); } catch {}
  self.postMessage({ id, code });
};
