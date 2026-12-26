/* Iconos de la app: Phosphor (lo más parecido a SF Symbols que se puede usar en web).
   Mismos nombres que tenía con lucide-react, así el componente no cambia.
   Regla tipo iOS: "regular" por defecto; "bold" en + − ✓ y flechas; "fill" para estados hechos (sincronizado).
   Un strokeWidth ≥ 3 (como se usaba con lucide) pide "bold". */
import {
  Minus as PMinus, Plus as PPlus, ArrowCounterClockwise, Check as PCheck, X as PX, Trash, ClockCounterClockwise,
  Eye as PEye, EyeSlash, UserCircle, CloudCheck, CloudSlash, CaretRight, CaretLeft, ArrowRight as PArrowRight, DotsThree,
  ListChecks as PListChecks, ArrowsSplit, GearSix, CalendarBlank, ArrowsLeftRight, Barcode as PBarcode,
  BookmarkSimple, Question, Tray, WhatsappLogo, Copy as PCopy, Image as PImage,
} from "@phosphor-icons/react";

const make = (C, weight = "regular") => {
  const Icon = ({ size = 24, strokeWidth, ...rest }) => (
    <C size={size} weight={strokeWidth >= 3 ? "bold" : weight} {...rest} />
  );
  return Icon;
};

export const Minus = make(PMinus, "bold");
export const Plus = make(PPlus, "bold");
export const RotateCcw = make(ArrowCounterClockwise);
export const Check = make(PCheck, "bold");
export const X = make(PX, "bold");
export const Trash2 = make(Trash);
export const History = make(ClockCounterClockwise);
export const EyeOff = make(EyeSlash);
export const Eye = make(PEye);
export const User = make(UserCircle);
export const Cloud = make(CloudCheck, "fill");
export const CloudOff = make(CloudSlash);
export const ChevronRight = make(CaretRight, "bold");
export const ChevronLeft = make(CaretLeft, "bold");
export const ArrowRight = make(PArrowRight, "bold");
export const MoreHorizontal = make(DotsThree, "bold");
export const ListChecks = make(PListChecks);
export const Split = make(ArrowsSplit);
export const Settings = make(GearSix);
export const Calendar = make(CalendarBlank);
export const Compare = make(ArrowsLeftRight);
export const Barcode = make(PBarcode);
export const Bookmark = make(BookmarkSimple, "fill");
export const WhatsApp = make(WhatsappLogo);
export const Copy = make(PCopy);
export const Picture = make(PImage);
export const Inbox = make(Tray);
export const Help = make(Question);
