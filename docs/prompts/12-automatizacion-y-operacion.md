# Prompt 12 · Automatización diaria y operación

> **Cuándo:** con la cadena completa funcionando a mano (05-11).
> **Resultado:** el sistema funciona solo cada día y la persona solo decide. Además:
> - avisa de plazos;
> - vigila las fuentes;
> - controla el gasto en IA;
> - tiene copias de seguridad;
> - tiene un manual de incidencias.
>
> **En este repositorio:** pendiente. Hoy cada paso se lanza con un botón del programa local.

---

## Contexto

El objetivo de Impulsax es dejar de buscar a mano. La ejecución diaria tiene que:
- **respetar los límites de cada fuente:**
  - feed como mucho cada 15 minutos y sin `next`;
  - Cataluña, solo de 20:00 a 07:00;
  - pausas entre peticiones;
- **poder recuperarse:** si se corta a medias, la siguiente ejecución continúa sin duplicar nada;
- **costar poco y de forma previsible.**

## Tarea

1. **Orquestador** (`scripts/diario.ts`), idempotente y por etapas:
   1. Feed del día de las dos sindicaciones e ingesta (05).
   2. Clasificación: reglas y, para las dudosas, lote de IA (06).
   3. Descarga de pliegos de las plataformas autorizadas, dentro de su horario (07). Lo que no se pueda descargar pasa a "Pliegos por descargar" del panel.
   4. Lote de IA del lector (09) y del encaje (10) para las que ya tengan pliegos. Se recogen los resultados de los lotes anteriores.
   5. Avisos (punto 3).

   Requisitos del orquestador:
   - cada etapa registra su inicio, su fin y sus cifras en `ejecuciones`;
   - una etapa que falla no impide las demás si no dependen de ella;
   - un **bloqueo** (archivo o `pg_advisory_lock`) impide dos ejecuciones a la vez.
2. **Programación,** según dónde corra:
   - **En el ordenador del equipo (Windows):** Programador de tareas (`schtasks`) que lance `node scripts/diario.ts`:
     - el feed a las 08:00, 14:00 y 20:00;
     - la descarga y los lotes de IA a las 21:00, dentro del horario de Cataluña.
     - Hay que documentar que el equipo debe estar encendido, o usar "ejecutar en cuanto sea posible".
   - **En un servidor (recomendado cuando haya versión web):** contenedor con `cron` o un programador gestionado, en una región de la UE, con PostgreSQL gestionado.
   - Usa GitHub Actions programado solo si los datos y secretos pueden estar allí. En ese caso, la caché y el disco no persisten: todo va a la base de datos.
3. **Avisos** (`src/avisos/`):
   - **Resumen diario por correo** al equipo: nuevas que encajan, con importe y cierre; las que cierran en 3 y 7 días; pliegos por descargar; fichas con errores.
   - **Aviso de plazo**, con el instante calculado con la zona IANA del plazo.
   - Correo por SMTP con credenciales en `.env`. Las destinatarias las configura el equipo, nunca el código.
   - Texto en castellano, con enlaces al panel. Sin adjuntos pesados.
   - Plantilla probada con un transporte simulado.
4. **Vigilancia de fuentes:**
   - Alerta si se cumple alguna de las condiciones del prompt 05:
     - una fuente lleva 24 h sin ejecución correcta;
     - devuelve 0 entradas;
     - cae más del 50 % frente a la media de los 7 días anteriores;
     - suben mucho las entradas inválidas.
   - Alerta también si cambia el robots.txt de una plataforma autorizada (se guarda su huella y se compara). Cuando cambia, **la descarga automática de esa plataforma se suspende** hasta que alguien la revise.
5. **Presupuesto de IA:**
   - tope mensual en `.env` (por ejemplo, `PRESUPUESTO_IA_USD=50`);
   - antes de cada lote se estima su coste. Si el gasto del mes más la estimación supera el tope, el lote no se lanza y se avisa;
   - el gasto real (calculado con `usage`) se guarda por licitación y paso.
6. **Observabilidad:** registros en JSON por línea (etapa, fuente, cifras, duración, error) sin datos personales ni claves, y una vista "Salud del sistema" en el panel (última ejecución por etapa, alertas abiertas, gasto del mes).
7. **Copias y recuperación:**
   - `pg_dump` diario con 30 días de retención;
   - copia de `pliegos/`;
   - prueba de restauración documentada.
   - Los feeds guardados en `datos/feeds/` permiten reprocesar sin volver a pedirlos.
8. **Manual de incidencias** (`docs/operacion.md`), con qué mirar y qué hacer en cada caso:
   - la fuente no responde;
   - cambia el formato;
   - cambia un robots.txt;
   - se supera el presupuesto;
   - una ficha sale con errores;
   - se cae la máquina;
   - hay que rotar la clave.

## Restricciones

- Nada de lo programado puede saltarse las reglas de fuentes: el orquestador llama a los mismos módulos que los botones, con las mismas comprobaciones.
- La PLACSP sigue sin descarga automática de pliegos y sin `next` hasta que Hacienda responda. El correo lo envía una persona.
- Las llamadas a la IA, solo dentro del presupuesto aprobado. Un cambio de modelo o de prompt que suba el coste se aprueba antes.
- Pruebas con reloj, red, correo y cliente de IA simulados.

## Criterios de aceptación

- `diario.ts` ejecutado dos veces seguidas con los mismos datos: la segunda vez no crea nada nuevo, no hace peticiones de más (por la caché de 15 minutos) y no lanza lotes repetidos.
- Simulación de un corte a mitad del lote de IA: la siguiente ejecución recoge el lote por su id y no lo paga dos veces.
- Si el presupuesto se agota, el lote no se lanza y se avisa.
- Si cambia el robots.txt de una plataforma autorizada, su descarga se suspende y se avisa.
- El resumen diario con datos del 24/11/2026 se genera bien con el transporte simulado.
- El manual cubre cada alerta que el sistema puede emitir.

## Entrega

- Calendario de ejecución con la justificación de cada hora.
- Coste mensual estimado: IA, servidor y base de datos.
- Ejemplo del correo diario.
- Manual de incidencias.
