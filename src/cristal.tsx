// @ts-nocheck
/* Cristal bajo lo que se queda fijo mientras la lista se desliza, en las hojas y en la lista del escáner (Yomer, 26 dic 2026).
   Las pantallas (Page, en flujoNuevo.tsx) no lo usan desde el 30 dic: su lista empieza debajo de la cabecera, con `Edge`.
   El desenfoque va en una capa aparte, no en la cabecera: si no, los botones de cristal de dentro se quedarían sin el suyo */
import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

const FILTER = "blur(8px) saturate(180%)";
/* el velo solo está mientras hay algo debajo (Yomer, 26 dic: en reposo borraba «Diciembre» y el alto de las primeras tarjetas):
   aparece en los primeros FADE px de desplazamiento y se va al volver al principio (o al final, el de abajo) */
const FADE = 16;
const scrollerOf = (el) => { while ((el = el?.parentElement)) if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el; return null; };
const useFade = (veil, up, list) => useEffect(() => { // no useLayoutEffect: la lista va después en el árbol y su ref aún no estaría
  const box = list ? list.current : scrollerOf(veil.current);
  if (!box) return;
  const fit = () => {
    const under = up ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop;
    if (veil.current) veil.current.style.opacity = Math.max(0, Math.min(1, under / FADE));
  };
  fit();
  box.addEventListener("scroll", fit, { passive: true });
  const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit); // al abrirse un desplegable cambia lo que queda debajo
  for (const el of [box, ...box.children]) ro?.observe(el);
  return () => { box.removeEventListener("scroll", fit); ro?.disconnect(); };
}, []);

/* cerca de su borde el desenfoque pierde fuerza y dejaba ver las letras de debajo: la capa sigue EDGE px más y la máscara esconde lo que sobra */
const EDGE = 28;
/* `drop`: cuánto asoma por debajo de la cabecera; corto donde la primera fila va pegada a ella, para no velarla en reposo */
export const Veil = ({ up = false, drop = 6, tint = "rgba(236,232,227,.66)", list = null }) => {
  const ref = useRef(null);
  useFade(ref, up, list);
  const fade = `linear-gradient(to ${up ? "top" : "bottom"}, #000 calc(100% - ${EDGE + drop + 4}px), transparent calc(100% - ${EDGE}px))`; // el borde se deshace, sin línea
  return <span ref={ref} aria-hidden="true" className="st-veil" style={{ position: "absolute", left: 0, right: 0, [up ? "bottom" : "top"]: 0, [up ? "top" : "bottom"]: -drop - EDGE, zIndex: -1, pointerEvents: "none", opacity: 0,
    background: tint, WebkitBackdropFilter: FILTER, backdropFilter: FILTER, WebkitMaskImage: fade, maskImage: fade }} />;
};

/* borde sin cristal, para la lista que empieza debajo de su cabecera (las pantallas, ver Page): un degradado corto del color del
   fondo, solo mientras hay algo deslizado, para que las tarjetas no se corten en seco. Aquí no hay desenfoque */
export const Edge = ({ list }) => {
  const ref = useRef(null);
  useFade(ref, false, list);
  return <span ref={ref} aria-hidden="true" className="st-edge" style={{ position: "absolute", left: 0, right: 0, top: 0, height: 12, zIndex: 5, pointerEvents: "none", opacity: 0, background: "linear-gradient(#ECE8E3, rgba(236,232,227,0))" }} />;
};

/* lo que se desliza (`children`) con una cabecera y, si hay, un pie de cristal encima. Su alto se mide y se deja libre arriba y
   abajo con --top y --bottom, sin pasar por React: la cabecera de la portada cambia de alto (aviso, búsqueda) */
export const GlassScroll = ({ top, bottom, topStyle, bottomStyle, drop, tint, scrollRef, className = "", style = {}, children, ...rest }) => {
  const own = useRef(null), head = useRef(null), foot = useRef(null);
  const list = scrollRef || own;
  useLayoutEffect(() => {
    const fit = () => {
      list.current?.style.setProperty("--top", `${head.current?.offsetHeight || 0}px`);
      list.current?.style.setProperty("--bottom", `${foot.current?.offsetHeight || 0}px`);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    for (const el of [head.current, foot.current]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [!!bottom]);
  return (
    <div className="st-under flex flex-col" style={{ position: "relative", flex: "1 1 auto", minHeight: 0 }}>
      <div ref={head} style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, ...topStyle }}><Veil drop={drop} tint={tint} list={list} />{top}</div>
      <div ref={list} className={className} {...rest} style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch",
        paddingTop: "var(--top)", paddingBottom: "var(--bottom)", scrollPadding: "var(--top) 0 var(--bottom)", ...style }}>{children}</div>
      {bottom && <div ref={foot} style={{ position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 10, ...bottomStyle }}><Veil up drop={drop} tint={tint} list={list} />{bottom}</div>}
    </div>
  );
};

/* título de las hojas que se deslizan enteras (relleno lateral de 16 px): se queda arriba, con su botón de cerrar */
export const stuck = () => ({ position: "sticky", top: 0, zIndex: 10, flexShrink: 0 });
export const SheetHead = ({ children }) => <div style={{ ...stuck(), margin: "-8px -16px 0", padding: "8px 16px 0" }}><Veil drop={2} />{children}</div>;

/* cuerpo de una hoja con título y botón fijos; empieza debajo del tirador de la hoja (13 px) */
export const SheetScroll = ({ title, footer, children }) => (
  <div className="flex flex-col" style={{ marginTop: -13, flex: "1 1 auto", minHeight: 0 }}>
    <GlassScroll top={<h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{title}</h2>} topStyle={{ padding: "27px 20px 6px" }}
      bottom={footer} bottomStyle={{ padding: "12px 16px calc(16px + env(safe-area-inset-bottom, 0px))" }}>
      <div className="flex flex-col gap-3" style={{ padding: "8px 12px 16px" }}>{children}</div>
    </GlassScroll>
  </div>
);

/* franja de la hora del iPhone con una hoja abierta (Yomer, 30 dic: el fondo se oscurecía y la franja se quedaba clara). Invisible: iOS
   solo le lee el color (ver .st-strip en index.html). Va en body, porque dentro de la hoja quedaría debajo de la arena; al ir después de ella, gana (y la del arranque sigue por encima de las dos).
   El color de serie es el del fondo con el velo de las hojas encima: rgba(30,26,29,.45) sobre #ECE8E3 */
export const Strip = ({ color = "#8F8B8A" }) => createPortal(<div aria-hidden="true" className="st-strip" data-sheet-strip="" style={{ backgroundColor: color }} />, document.body);
