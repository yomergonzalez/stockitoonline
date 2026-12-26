// @ts-nocheck
/* Cristal bajo lo que se queda fijo mientras la lista se desliza (Yomer, 26 dic 2026: en la Ayuda la lista se cortaba en seco bajo
   el título). La cabecera va DENTRO de lo que se desliza, pegada arriba (sticky), y así el contenido pasa por debajo sin medir alturas.
   El desenfoque va en una capa aparte, no en la cabecera: si no, los botones de cristal de dentro se quedarían sin el suyo */
const FILTER = "blur(22px) saturate(180%)";
export const Veil = ({ up = false }) => {
  const fade = `linear-gradient(to ${up ? "top" : "bottom"}, #000 calc(100% - 22px), transparent)`; // el borde se deshace, sin línea
  return <span aria-hidden="true" className="st-veil" style={{ position: "absolute", left: 0, right: 0, [up ? "bottom" : "top"]: 0, [up ? "top" : "bottom"]: -18, zIndex: -1, pointerEvents: "none",
    background: "rgba(236,232,227,.5)", WebkitBackdropFilter: FILTER, backdropFilter: FILTER, WebkitMaskImage: fade, maskImage: fade }} />;
};
export const stuck = (z = 10) => ({ position: "sticky", top: 0, zIndex: z, flexShrink: 0 });

/* cuerpo de una hoja con título y botón fijos; empieza debajo del tirador de la hoja (13 px) */
export const SheetScroll = ({ title, footer, children }) => (
  <div className="flex-1 overflow-y-auto flex flex-col" style={{ marginTop: -13, minHeight: 0, overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", scrollPadding: "76px 0 100px" }}>
    <div style={{ ...stuck(), padding: "27px 20px 6px" }}><Veil /><h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{title}</h2></div>
    <div className="flex flex-col gap-3 *:shrink-0" style={{ flex: "1 0 auto", padding: "8px 12px 16px" }}>{children}</div>
    <div style={{ position: "sticky", bottom: 0, zIndex: 10, flexShrink: 0, padding: "12px 16px calc(16px + env(safe-area-inset-bottom, 0px))" }}><Veil up />{footer}</div>
  </div>
);
