# Conectar Stockito con Google Sheets

Cada vez que alguien toca **Guardar** en el resumen (o reinicia el conteo), el conteo se guarda en
una hoja de Google tuya, con el **apodo** de quien contó. Cada teléfono solo ve sus propios conteos en
la app, aunque otra persona use el mismo apodo. La hoja es privada: solo tú la ves; la app habla con ella a través de un pequeño script.

Se hace una sola vez y lleva unos 10 minutos.

## 1. Crear la hoja

1. Entra en <https://sheets.new> con tu cuenta de Google (crea una hoja nueva).
2. Ponle un nombre arriba a la izquierda, por ejemplo **Stockito – conteos**.

## 2. Pegar el script

1. En la hoja: menú **Extensiones → Apps Script**. Se abre una pestaña nueva con un editor.
2. Borra todo lo que hay en el archivo `Código.gs` (`Code.gs`).
3. Copia **todo** el contenido de [`Code.gs`](Code.gs) y pégalo ahí.
4. Pulsa el icono de **guardar** (💾).

## 3. Publicarlo como aplicación web

1. Arriba a la derecha: **Implementar → Nueva implementación**.
2. En "Seleccionar tipo" (el engranaje ⚙️) elige **Aplicación web**.
3. Rellena:
   - **Descripción:** Stockito
   - **Ejecutar como:** **Yo** (tu correo)
   - **Quién tiene acceso:** **Cualquier persona**
4. Pulsa **Implementar**.
5. Google pedirá permiso: **Autorizar acceso** → elige tu cuenta → si aparece
   "Google no ha verificado esta aplicación", pulsa **Configuración avanzada → Ir a Stockito (no seguro)**
   → **Permitir**. Es normal: el script es tuyo y solo toca esta hoja.
6. Copia la **URL de la aplicación web** (empieza por `https://script.google.com/macros/s/` y
   termina en `/exec`).

## 4. Conectar la app

Pega esa URL en `SHEETS_URL`, al principio de
[`src/InventarioNespresso.tsx`](../src/InventarioNespresso.tsx), y sube el cambio a `main`
(o pásasela a Claude para que lo haga).

## Qué verás en la hoja

- **Conteos:** una fila por cada color/producto con cantidad mayor que 0: ID, fecha, apodo,
  categoría, modelo, marca, color y cantidad. Puedes filtrar por apodo o fecha.
- **Datos:** una fila por conteo con todos los datos en formato técnico. La usa la app para
  mostrar el historial — **no la edites**.
- **Eventos:** aperturas de la app, guardados y borrados, con fecha y apodo. Solo crece.

## Ver quién vuelve: pestaña "Uso semanal" (opcional)

Para saber si alguien además de ti usa la app cada semana:

1. En el editor de Apps Script, pulsa **＋ → Script** y llámalo `Uso`.
2. Pega **todo** el contenido de [`Uso.gs`](Uso.gs) y guarda (💾). No hace falta volver a implementar.
3. Recarga la hoja. Aparece el menú **Stockito → Actualizar uso semanal**. La primera vez Google
   pedirá permiso otra vez.
4. Se crea la pestaña **Uso semanal**: un resumen por apodo (primer y último conteo, semanas
   activas, total, "¿Ha vuelto?", días desde el último, unidades por conteo, día y hora
   habituales), una tabla de conteos por semana y apodo, y los últimos 100 conteos uno a uno
   (día, hora, unidades, productos distintos, unidades en "otros").
5. Si quieres que se actualice sola cada lunes: en el editor elige la función
   `activarUsoSemanalAutomatico` y pulsa **Ejecutar** una vez.

Desde la versión de la app del 28/11/2026, cada conteo guardado lleva también **cómo se hizo**:
minutos que llevó, cuántos cambios, cuántos escritos a mano, cuántas veces se deshizo, cuántos
modelos se marcaron como revisados, si siguió un conteo anterior, cómo se envió (Guardar,
WhatsApp, Copiar, Imagen, Reiniciar), si la app está instalada en el móvil, el sistema (iPhone,
Android…), la versión, y el **recorrido**: en qué orden tocó los modelos, cuántos segundos pasó en
cada sección (Original, Vertuo, Otros), cuántas veces usó los accesos rápidos y hasta dónde bajó
en la lista. "Uso semanal" añade una tabla de **patrones** por modelo: en qué % de conteos se toca,
en qué posición y cuántas veces es el primero. Esto sale en "Uso semanal" sin hacer nada más.

Para ver también **cuántas veces abren la app** (aunque no guarden) y **los borrados**, actualiza
`Code.gs` con la versión nueva y vuelve a implementar (ver abajo, "Si cambias el script"). Se crea
una pestaña **Eventos** que solo crece: una fila por apertura, guardado y borrado. No la edites.
Si no lo actualizas, la app funciona igual; solo faltan esos dos datos.

## Escáner de cajas (/demo/): pestaña «Códigos»

El escáner de prueba comparte entre todos los teléfonos qué máquina es cada código de barras.
Con el `Code.gs` nuevo implementado (ver abajo), la primera vez que alguien enseña un código se
crea la pestaña **Códigos** con una fila por código. El primero que enseña un código lo fija;
si alguien se equivoca, corrige o borra esa fila a mano. Sin el script nuevo, cada teléfono
recuerda solo los códigos que aprendió él.

## Si cambias el script más adelante

Después de editar `Code.gs`: **Implementar → Gestionar implementaciones → ✏️ (editar) →
Versión: Nueva versión → Implementar**. Así la URL sigue siendo la misma.

## A tener en cuenta

- Cada teléfono tiene un id al azar (columna **Clave** de Datos: `id:d…`) y solo ve sus conteos.
  El apodo solo se muestra. Los conteos guardados antes de este cambio (Clave = apodo) los recoge
  una vez el teléfono que ya usaba ese apodo, la primera vez que abre la versión nueva; un teléfono
  nuevo con el mismo apodo no los ve.
- Al cambiar de teléfono, el historial no viaja: el nuevo empieza vacío.
- Sin internet, los conteos quedan "pendiente de enviar" en el teléfono y se suben solos después.
- El conteo que se está haciendo (sin guardar) sigue estando solo en el teléfono.
