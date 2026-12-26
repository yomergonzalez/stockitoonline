// @ts-nocheck
/* Iconos de Stockito, «Palitos» (Yomer, 26 dic 2026: no le gustaban los de una colección gratuita). Dibujos propios que
   salen del logo: líneas rectas y redondeadas en el color del texto (`l`) y, en cada icono, un trazo ciruela (`a`), como la raya
   que cruza los palitos. «Contar» es el propio logo. Lienzo de 24 × 24, dibujo de 3 a 21.
   - Grosor: 1,7 (Yomer, el mismo día: con 2 se veían gruesos); los signos 2,1 y el logo 1,95.
   - Los signos (+ − ✓ ✕ y flechas) son de un solo color y más gruesos.
   - `solid` = estado hecho: relleno, con `k` calado (Registrado, sincronizado).
   - El trazo ciruela se mezcla con el color del texto, así se ve también en blanco sobre ciruela o sobre la cámara sin decirle nada.
     Un navegador sin color-mix (Safari < 16.2) lo pinta del color del texto. */
import { useId } from "react";

const ACCENT = { stroke: "color-mix(in srgb, currentColor 45%, #D060B4)" };

const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const rect = (x, y, w, h, q) => `M${x + q} ${y}h${w - 2 * q}a${q} ${q} 0 0 1 ${q} ${q}v${h - 2 * q}a${q} ${q} 0 0 1 ${-q} ${q}h${2 * q - w}a${q} ${q} 0 0 1 ${-q} ${-q}v${2 * q - h}a${q} ${q} 0 0 1 ${q} ${-q}z`;

const make = ({ l, a, solid, k, w = 1.7, aw = w + 0.17 }) => {
  // weight="bold" = un poco más grueso (el botón de contar mientras se pulsa)
  const Icon = ({ size = 24, weight, strokeWidth, color, ...rest }) => {
    const id = useId(), more = weight === "bold" && a ? 0.35 : 0;
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" color={color} aria-hidden="true" {...rest}>
        {solid && <>
          <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><path d="M0 0h24v24H0z" fill="#fff" stroke="none" /><path d={k} stroke="#000" strokeWidth="2.2" /></mask>
          <path d={solid} fill="currentColor" stroke="none" mask={`url(#${id})`} />
        </>}
        {l && <path d={l} strokeWidth={w + more} />}
        {a && <path d={a} strokeWidth={aw + more} style={ACCENT} />}
      </svg>
    );
  };
  return Icon;
};
const sign = (l, w = 2.1) => make({ l, w });

/* signos */
export const Plus = sign("M12 4.5v15M4.5 12h15");
export const Minus = sign("M4.5 12h15");
export const X = sign("M6 6l12 12M18 6 6 18");
export const Check = sign("M4.5 12.8l4.8 5L19.5 6.5");
export const CaretLeft = sign("M15 4.5 7.5 12l7.5 7.5");
export const CaretRight = sign("M9 4.5l7.5 7.5L9 19.5");
export const CaretDown = sign("M4.5 9l7.5 7.5L19.5 9");
export const ArrowRight = sign("M4 12h16M13.5 5.5 20 12l-6.5 6.5");
export const DotsThree = sign("M5 12v.01M12 12v.01M19 12v.01", 3.1);
export const Undo = sign("M4.5 9h9.8a5.2 5.2 0 0 1 0 10.4H8M8.7 4.7 4.4 9l4.3 4.3");

/* el logo: las mismas proporciones que TallyMark */
export const Tally = make({ l: "M4.3 4.1v15.8M9.3 4.1v15.8M14.3 4.1v15.8M19.4 4.1v15.8", a: "M2.1 17 22.3 7", w: 1.95, aw: 2.1 });
/* un código de barras de verdad, solo para «Enseñar un código» */
export const Barcode = make({ l: "M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M8 8v8M16 8v8", a: "M12 8v8" });

export const History = make({ l: "M4.2 8.2A8.6 8.6 0 1 1 3.4 12M3.6 4.2v4.3h4.3", a: "M12 7.4V12l3.2 2.6" });
export const Settings = make({ l: "M5.5 3.5v6.2M5.5 15.3v5.2M12 3.5v2.2M12 11.3v9.2M18.5 3.5v8.2M18.5 17.3v3.2", a: circle(5.5, 12.5, 2.6) + circle(12, 8.5, 2.6) + circle(18.5, 14.5, 2.6) });
export const Share = make({ l: "M8 9.5H6.5a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-7.5a2 2 0 0 0-2-2H16", a: "M12 14.5V3M8.2 6.5 12 2.8l3.8 3.7" });
export const Search = make({ l: circle(10.5, 10.5, 6.8), a: "M15.6 15.6 21 21" });
export const WhatsApp = make({ l: "M3.3 20.7l1.3-4.6A8.7 8.7 0 1 1 7.9 19.4z", a: "M9 8.3c-.7 3.6 3.1 7.4 6.7 6.7l.4-1.9-2.2-1-1 1c-1-.4-1.7-1.1-2.1-2.1l1-1-1-2.1z", aw: 1.3 });
export const Copy = make({ l: rect(8.5, 8.5, 12, 12, 2.4) + "M15.5 5.3A2 2 0 0 0 13.5 3.5h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 1.8 2", a: "M12 14.5h5" });
export const Picture = make({ l: rect(3, 4, 18, 16, 2.6) + circle(8.3, 9.2, 1.3), a: "M4 18.5l5-4.8 3 2.7 4.3-4.6 4.5 4.7" });
export const Pencil = make({ l: "M4 20l1-4.7L16.2 4.1a1.8 1.8 0 0 1 2.6 0l1.1 1.1a1.8 1.8 0 0 1 0 2.6L8.7 19z", a: "M14 6.4l3.6 3.6" });
export const Trash = make({ l: "M5.8 7l.9 12a2 2 0 0 0 2 1.9h6.6a2 2 0 0 0 2-1.9l.9-12M10 11.2v5.5M14 11.2v5.5", a: "M3.8 6.8h16.4M9 6.5V4.3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2.2" });
export const User = make({ l: circle(12, 8, 4.2), a: "M4.5 20.5c.8-4 3.7-5.8 7.5-5.8s6.7 1.8 7.5 5.8" });
export const Help = make({ l: circle(12, 12, 9), a: "M9.4 9.7a2.7 2.7 0 1 1 3.9 2.4c-.9.4-1.3.9-1.3 1.7M12 16.9v.01" });
export const Split = make({ l: "M9 4.5H5.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H9M15 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H15", a: "M12 2.8v18.4" });
export const Storefront = make({ l: "M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7M9.5 20.5v-5h5v5", a: "M3.5 9.5l2-5.7h13l2 5.7z" });
export const Package = make({ l: "M12 3l8 4.3v9.4L12 21l-8-4.3V7.3zM4.3 7.5 12 11.7l7.7-4.2M12 11.7V21", a: "M8 5.2l8 4.3" });
export const Keyboard = make({ l: rect(2.5, 5.5, 19, 13, 2.6) + "M6.5 9.7v.01M10.2 9.7v.01M13.8 9.7v.01M17.5 9.7v.01", a: "M8 14.5h8" });
export const Flashlight = make({ l: "M7 3.5h10v3.2l-2.3 3.8v8a2 2 0 0 1-2 2h-1.4a2 2 0 0 1-2-2v-8L7 6.7z", a: "M12 12.5V15" });
export const SpeakerHigh = make({ l: "M3.5 9.5v5h3.3l5.2 4.3V5.2L6.8 9.5z", a: "M15.5 9.3v5.4M19.3 6.8v10.4" });
export const SpeakerSlash = make({ l: "M3.5 9.5v5h3.3l5.2 4.3V5.2L6.8 9.5z", a: "M15.5 9.5l5 5M20.5 9.5l-5 5" });
export const ListNumbers = make({ l: "M10.5 6h10M10.5 12h10M10.5 18h10", a: "M4.5 4.5v3M4.5 10.5v3M4.5 16.5v3" });
export const ListChecks = make({ l: "M12 6h8.5M12 12h8.5M12 18h8.5", a: "M3.3 6l1.7 1.8L8.3 4.3M3.3 12l1.7 1.8 3.3-3.5M3.3 18l1.7 1.8 3.3-3.5" });
export const Play = make({ solid: "M7.5 4.2v15.6a1 1 0 0 0 1.5.85l12.3-7.8a1 1 0 0 0 0-1.7L9 3.35a1 1 0 0 0-1.5.85z", k: "" });
export const PlayCircle = make({ l: circle(12, 12, 9), a: "M10.2 8.5v7l5.5-3.5z" });
export const ChatText = make({ l: "M4 5.5h16v11.3h-9l-4.5 3.7v-3.7H4z", a: "M8 9.5h8M8 12.8h5" });
export const Phone = make({ l: rect(6.5, 2.8, 11, 18.4, 2.6), a: "M10.5 17.7h3" });
export const Inbox = make({ l: rect(3.5, 4, 17, 16, 2.6), a: "M3.8 13.5h4.5l1.5 2.5h4.4l1.5-2.5h4.5" });
export const Eye = make({ l: "M2.5 12C4.5 8 8 5.8 12 5.8S19.5 8 21.5 12c-2 4-5.5 6.2-9.5 6.2S4.5 16 2.5 12z", a: circle(12, 12, 2.5) });
export const EyeOff = make({ l: "M2.5 12C4.5 8 8 5.8 12 5.8S19.5 8 21.5 12c-2 4-5.5 6.2-9.5 6.2S4.5 16 2.5 12z", a: "M4.5 19.5l15-15" });
export const Calendar = make({ l: rect(3.5, 5, 17, 15.5, 2.6) + "M8 3v4M16 3v4", a: "M4 10.5h16" });
export const Compare = make({ l: "M4 8h16M16 4l4 4-4 4", a: "M20 16H4M8 12l-4 4 4 4" });

const CLOUD = "M7 19a4.7 4.7 0 0 1-.7-9.35A6.2 6.2 0 0 1 18.2 10.5 4.3 4.3 0 0 1 17.5 19z";
export const CloudOff = make({ l: CLOUD, a: "M4.5 20.5l15-16" });
/* hechos */
export const Cloud = make({ solid: CLOUD, k: "M8.8 13.7l2.3 2.3 4.2-4.5" });
export const CheckCircle = make({ solid: circle(12, 12, 9.2), k: "M7.9 12.3l2.8 2.9 5.5-6" });
export const Bookmark = make({ solid: "M6 5.5A2.5 2.5 0 0 1 8.5 3h7A2.5 2.5 0 0 1 18 5.5v14.7a.8.8 0 0 1-1.25.65L12 17.5l-4.75 3.35A.8.8 0 0 1 6 20.2z", k: "" });
