// @ts-nocheck
/* Lado de la página del segundo hilo. Una imagen cada vez. Si el hilo no arranca, falla o no contesta en 3 s, ready() pasa a
   false y el lector sigue en un solo hilo, como antes. make() → Worker */
const LOST_MS = 3000;
export const makeHelper = (make, onFail = () => {}) => {
  let w = null, busy = null, done = null, id = 0;
  const fail = (why) => { try { w?.terminate(); } catch {} if (w) onFail(why); w = null; busy = done = null; };
  try {
    w = make();
    w.onerror = (e) => fail(e?.message || "error");
    w.onmessage = ({ data }) => { if (busy?.id === data.id) { done = { ...busy.tag, code: data.code }; busy = null; } };
  } catch { w = null; }
  return {
    ready: () => { if (busy && performance.now() - busy.at > LOST_MS) fail("lento"); return !!w; },
    free: () => !!w && !busy && !done,
    send: (step, img, eans, tag) => { busy = { id: ++id, tag, at: performance.now() }; w.postMessage({ id, step, img, eans }, [img.data.buffer]); },
    take: () => { const r = done; done = null; return r; },
    close: () => { try { w?.terminate(); } catch {} w = null; },
  };
};
