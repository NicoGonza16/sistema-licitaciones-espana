# Prompt 11 · Programa local y panel

> **Cuándo:** con datos (05), documentos (07), validador (08) y lector (09).
> **Resultado:**
> - un panel para dos personas no técnicas, en castellano y sin comandos;
> - dos formas de usarlo: un programa local con botones, y un archivo HTML que se abre con doble clic.
>
> **En este repositorio:**
> - hechos: `src/panel/` (`datos.ts`, `generar.ts`, `plantilla.html`), `src/aplicacion/servidor.ts`, `scripts/aplicacion.ts`, `scripts/panel.ts`, `Abrir panel.cmd` y `.claude/launch.json` ("panel");
> - pendiente: la versión web multiusuario (`web/`).

---

La interfaz es del subagente `panel`. El servidor y los datos (`src/aplicacion/`, `src/panel/datos.ts`) los toca la sesión principal o quien ella diga.

## Contexto

Quienes usan el panel son personal de administración y ventas. Necesitan ver sin esfuerzo:
- qué ha salido hoy que les interese;
- cuánto pagan;
- cuándo cierra;
- qué falta (pliegos por descargar, fichas pendientes);
- qué dice cada pliego, con su cita para comprobarlo.

No deben ver un JSON, un comando ni un error técnico.

## Tarea

1. **Datos del panel** (`src/panel/datos.ts`): `construirRegistros(...)` es una función **pura** (sin disco ni red) que produce un `RegistroPanel` por licitación con:
   - plataforma (deducida del dominio del enlace), zona y administración;
   - importes, CPV, fecha de publicación, cierre con su zona y enlace en castellano (`fichaEnCastellano`);
   - documentos del feed y criterios del anuncio (se muestran solo si no hay ficha);
   - resultado de las reglas de informática con su motivo;
   - revisión del conjunto de prueba (nivel, motivo y pliegos no disponibles);
   - ficha con su validación y los pliegos recibidos.
2. **Generador** (`src/panel/generar.ts`): `generarPanel(opciones)` inyecta los registros y un `meta` (fecha, hora de generación, fuentes, `conServidor`, `descargaAutomatica`, jornadas, estado de la IA y última búsqueda) en la plantilla.
   - Un único HTML autocontenido, **sin dependencias externas** (ni CDN ni fuentes remotas), que funciona sin conexión.
   - `scripts/panel.ts ... --salida entregables/panel/panel-<fecha>.html` genera el archivo para el equipo.
3. **Interfaz** (`src/panel/plantilla.html`, "Radar de licitaciones"):
   - **Barra lateral:** Resumen, Licitaciones, Pendientes y Fuentes. Selector de jornada (`/?fecha=AAAA-MM-DD`).
   - **Resumen:** indicadores (publicadas en la jornada, de informática, que cierran en 7 días o menos, con ficha) y las próximas en cerrar.
   - **Licitaciones:**
     - tabla ordenable con filtros (plataforma, importe, estado de revisión, plazo) y búsqueda en el título y el órgano;
     - vistas rápidas;
     - exportación a CSV con separador `;` y BOM, para que Excel lo abra bien en español.
   - **Ficha lateral**, con pestañas:
     - Resumen: descripción en castellano y título oficial recortado con "Ver completo";
     - Pliegos;
     - Ficha: los cuatro bloques, cada dato con su cita y su página;
     - Dudas: incluye los errores y avisos del validador, en lenguaje llano.
   - **Pendientes:**
     - pliegos por descargar, con su enlace y el motivo si no se pueden conseguir;
     - fichas pendientes.
   - **Fuentes:** qué se ha leído, cuándo y la política de descarga de cada plataforma.
   - **Accesibilidad:**
     - contraste AA;
     - navegación con teclado y foco visible;
     - `aria-*` en pestañas y diálogos;
     - funciona a 375 px de ancho;
     - modo claro y oscuro.
   - Fechas en `dd/mm/aaaa`, importes con `Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })` y horas con su zona cuando no es la peninsular.
4. **Programa local** (`src/aplicacion/servidor.ts` y `scripts/aplicacion.ts`):
   - `node:http` escuchando **solo en 127.0.0.1**.
   - Rechaza con 403 las peticiones cuyo `Host` no sea `localhost:<puerto>` o `127.0.0.1:<puerto>`, y las que traigan un `Origin` distinto. Eso protege frente al *DNS rebinding* y frente a otra web que intente usar los botones.
   - Rutas:

     | Ruta | Qué hace |
     |---|---|
     | `GET /` | Panel de la jornada |
     | `GET /api/estado` | Estado del programa |
     | `POST /api/pdf` | "Agregar PDF". Detecta el tipo o lo pide; máximo 60 MB; cabecera `%PDF-` |
     | `POST /api/descargar` | Solo plataformas autorizadas |
     | `POST /api/buscar-descargas` | Busca pliegos en la carpeta Descargas |
     | `POST /api/buscar-nuevas` | Busca licitaciones nuevas en el feed |
     | `POST /api/estimar` y `POST /api/analizar` | "Analizar con IA" en dos pasos: estimar y confirmar |

   - Los errores se devuelven como `{ ok: false, error }` en castellano llano. Nunca una traza.
   - Cabeceras `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`. `requestTimeout` amplio para el análisis.
   - **Dependencias inyectables** (`pedir`, `dormir`, `ahora`, `clienteIa`) para probarlo entero sin red.
   - **Arranque:** `Abrir panel.cmd` comprueba que Node está instalado, carga `.env` con `process.loadEnvFile`, abre el navegador con `--abrir` y usa `~/Downloads` como bandeja.
5. **Versión web multiusuario** (pendiente, `web/`):
   - Next.js, React y Tailwind, leyendo de PostgreSQL (prompt 05), con inicio de sesión del equipo y decisiones con usuaria (prompt 10);
   - los avisos van por correo (prompt 12);
   - misma información y mismos textos que el panel local, que sigue sirviendo como modo sin conexión.

## Restricciones

- Todo en castellano y sin jerga técnica. Si algo falta, el panel dice qué es y qué hacer, con un botón si se puede.
- El servidor nunca escucha en `0.0.0.0`. No sirve archivos arbitrarios del disco: solo el HTML generado y las rutas de la API.
- Nada de `innerHTML` con texto de las fuentes sin escapar: los títulos y los pliegos son contenido de terceros.
- El panel lateral de la app de Claude no abre HTML de más de 512 KB. Para verlo ahí, usa el programa local (configuración "panel" de `.claude/launch.json`).

## Criterios de aceptación

- `pruebas/panel/datos.test.ts`: cada registro lleva su revisión, su plataforma y el enlace en castellano.
- `pruebas/aplicacion/servidor.test.ts` cubre:
  - el panel de la jornada;
  - "Agregar PDF" (tipo detectado por nombre, rechazo de lo que no es PDF, tipo desconocido y licitación inexistente);
  - estimar y analizar;
  - buscar nuevas;
  - la protección de `Origin` y `Host`;
  - la descarga sin peticiones a la PLACSP;
  - el aviso cuando no hay clave.
- Revisión manual en el navegador:
  - la jornada del 24/11/2026 muestra las 18 revisadas;
  - los filtros funcionan;
  - la ficha enseña las citas;
  - la vista "Pendientes" lista los pliegos que faltan;
  - funciona a 375 px y con el teclado.
- El HTML generado se abre con doble clic y sin conexión.

## Entrega

- Capturas de pantalla de cada vista.
- Lista de textos visibles para que la revise una persona no técnica.
- Tabla de rutas de la API con sus códigos de error.
- Plan de la versión web.
