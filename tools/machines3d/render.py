"""Renderiza las cafeteras 3D de la app (src/machines3d/*.webp).
   python3.13 -m venv venv && venv/bin/pip install bpy pillow
   venv/bin/python tools/machines3d/render.py              # todas
   venv/bin/python tools/machines3d/render.py pop--mint    # solo esas
   Para un color nuevo basta una línea en IMAGES (modelo--color, igual que en CATEGORIES)."""
import os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from PIL import Image
from lib import reset, render
import models as M
W, K, R = "#F1EFEA", "#121213", "#CE131C"
IMAGES = {
    "essenza-mini--blanca": (M.essenza, W), "essenza-mini--negra": (M.essenza, K), "essenza-mini--gris": (M.essenza, "#6E706C"),
    "essenza-mini--lima": (M.essenza, "#A9CC1E"), "essenza-mini--roja": (M.essenza, R),
    "inissia--blanca": (M.inissia, W), "inissia--roja": (M.inissia, R), "inissia--crema": (M.inissia, "#EADCBD"), "inissia--negra": (M.inissia, K),
    "pixie": (M.pixie,), "citiz": (M.citiz,), "lattissima-touch": (M.ltouch,), "lattissima-one": (M.lone,),
    "pop--blanca": (M.pop, W), "pop--roja": (M.pop, "#D8141C"), "pop--mint": (M.pop, "#66CDBB"), "pop--negra": (M.pop, K),
    "pop--azul": (M.pop, "#6C9BDD"), "pop--mango": (M.pop, "#F4A00F"),
    "next--roja": (M.next_, "#B5162B"), "next--premium-negro": (M.next_, "#101012", None, "#E4E5E7"), "next--gris-claro": (M.next_, "#C3C6C9"),
    "next--negro-mate": (M.next_, "#1A1A1C"), "next--gris-oscuro": (M.next_, "#5C5E62"), "next--blanca": (M.next_, W),
    "next--premium-marron": (M.next_, "#6B4430", True),
    "plus--blanca": (M.plus, W), "plus--negra": (M.plus, K), "plus--roja": (M.plus, "#C4161C"),
    "lattissima--blanca": (M.vlattissima, W), "lattissima--negra": (M.vlattissima, "#161618"),
    "bundle-pop-travel-mug--blanca": (M.bundle, W), "bundle-pop-travel-mug--negra": (M.bundle, "#161618"),
    "vertuo-up--blk": (M.vup, "#161618"), "vertuo-up--blue": (M.vup, "#3A6288"), "vertuo-up--white": (M.vup, "#EAE1D6", "#EAE1D6"), "vertuo-up--gris": (M.vup, "#8E9195"),
}
if __name__ == "__main__":
    out = os.path.join(HERE, "..", "..", "src", "machines3d"); os.makedirs(out, exist_ok=True)
    for n in sys.argv[1:] or IMAGES:
        fn, *a = IMAGES[n]; tmp = os.path.join(tempfile.gettempdir(), f"m3d-{n}.png")
        reset(); render(tmp, res=480, samples=96, **fn(*a))
        Image.open(tmp).resize((240, 240), Image.LANCZOS).save(os.path.join(out, n+".webp"), quality=86, method=6)
