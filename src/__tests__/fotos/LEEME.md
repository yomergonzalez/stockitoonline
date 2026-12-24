# Fotos reales para probar el lector

62 fotos del recuadro del escáner hechas por Carlos en la tienda (21 y 23 dic 2026). Son casos difíciles: casi todas son
lecturas que fallaron, así que «53 de 62» **no** es el porcentaje de acierto en el uso normal.

237, 262 y 264 son aparte: la foto 167 (brida tapando el código) leída por el iPhone de Yomer desde una pantalla (24 dic 2026).
No cuentan en ese «de 62».

`indice.json` dice, por modelo, los códigos impresos en la caja (leídos a ojo) y las fotos:

- `lee`: el escáner las lee hoy. Si una deja de leerse, el test falla.
- `pendiente`: aún no se leen. El test solo falla si el escáner da el código de otra caja. Cuando una empiece a leerse,
  el resumen la marca como «nueva»: pásala a `lee`.

**El repositorio es público.** Antes de añadir una foto, tapa con un color liso todo menos el código de barras del modelo
(EAN, `55N…` o `(01)…`): los números de serie (`260 …`, `Ser.Nr.`) no pueden subirse. Guárdala en WebP sin pérdida y sin
cambiar el tamaño. Las originales están en los archivos del proyecto, no aquí.

Tapar cambia un poco lo que ve el lector: 202 y 21dic-citiz se leían en la foto original y tapadas no.
