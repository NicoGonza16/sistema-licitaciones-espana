# Prompt 13 · Calidad, seguridad y entrega

> **Cuándo:** el apartado A, después de cada pieza; los apartados B y C, una vez; el D, al cerrar el reto.
> **Resultado:** cada pieza revisada por alguien que no la escribió, integración continua sin red, revisión de seguridad y entregables del reto.
> **En este repositorio:** hay revisiones de `qa-licitaciones` hechas en las sesiones de trabajo. El CI está pendiente porque la carpeta todavía no es un repositorio git.

---

## A · Revisión de una pieza

Pega esto en una sesión **distinta** de la que escribió el código, con el subagente `qa-licitaciones`. Solo lee y ejecuta comprobaciones; no edita.

> Revisa la pieza del prompt NN (rutas: …).
>
> 1. **Criterios de aceptación:** lee los del prompt NN y comprueba cada uno ejecutándolo, no leyendo el código. Di cuáles se cumplen y pega la salida.
> 2. **`npm run check`:** pega el resultado.
> 3. **Contrato:**
>    - ¿se valida toda salida con su esquema antes de guardarla?
>    - ¿hay tipos duplicados a mano?
>    - ¿algún esquema de IA usa `.optional()`, `min`, `max` o `int`?
> 4. **Fuentes:**
>    - ¿hay alguna petición que no pase por las políticas, el robots.txt o la pausa?
>    - ¿alguna prueba accede a la red?
>    - busca `fetch(` y `http` fuera de los módulos permitidos.
> 5. **IA:**
>    - ¿alguna llamada real sin estimación ni permiso?
>    - ¿las pruebas usan respuestas grabadas?
>    - ¿el prompt tiene versión?
> 6. **Medición:** si la pieza afecta a qué licitaciones salen o a qué dicen las fichas, mídela contra `pruebas/oro/` y lista las que se escapan y los datos mal sacados.
> 7. **Código:**
>    - errores que se tragan sin avisar;
>    - casos límite (null, vacío, zona horaria, archivo cortado, nombre con caracteres raros);
>    - textos visibles que no estén en castellano llano.
>
> Entrega una lista de hallazgos ordenada por gravedad, cada uno con `archivo:línea`, el escenario concreto que falla y una propuesta. No incluyas opiniones de estilo.

## B · Integración continua

1. Convierte la carpeta en un repositorio git, con `.gitignore` para `datos/`, `pliegos/`, `.env` y `node_modules/`.
2. Workflow `.github/workflows/check.yml`, en cada push y pull request:
   - Node 24 o superior;
   - `npm ci`;
   - `npm run check`;
   - `npm run esquemas` y `git diff --exit-code esquemas/`, para que el JSON Schema no quede desfasado.
3. **Prueba de "sin red":**
   - un archivo de arranque de pruebas (`--import`) sustituye `globalThis.fetch` y `http.request` hacia hosts que no son locales por una función que lanza un error;
   - una prueba que intente salir a internet falla en local y en CI.
4. `npm audit --omit=dev` en el CI, como aviso, no como bloqueo.

## C · Revisión de seguridad

Comprueba y documenta en `docs/seguridad.md`:

- **Programa local:**
  - solo escucha en 127.0.0.1;
  - comprueba `Host` y `Origin` (DNS rebinding y CSRF);
  - límite de tamaño;
  - nombres de archivo sin `..` ni rutas absolutas (busca *path traversal* en `agregarPdf` y `carpetaDe`);
  - no sirve archivos arbitrarios.
- **PDF de terceros:** `pdfjs-dist` en una versión actual (las antiguas permitían ejecutar código con fuentes manipuladas), cabecera `%PDF-` comprobada y sin ejecutar nada de su contenido. El texto de los pliegos y de los feeds se escapa al pintarlo en el panel (XSS).
- **XML:** `fast-xml-parser` sin entidades externas (XXE) y con validación por fragmento.
- **Secretos:**
  - `.env` fuera del repositorio;
  - ninguna clave en los registros, en las respuestas HTTP ni en los prompts;
  - plan de rotación.
- **Datos:**
  - el perfil de la empresa y las decisiones son internos;
  - las peticiones a fuentes no llevan datos personales;
  - la carpeta Descargas solo se lee para los nombres que coinciden con pliegos.
- **Inyección de instrucciones en los pliegos:** un pliego puede contener texto dirigido al modelo. La salida estructurada, el validador de citas y la revisión humana lo limitan. Documenta qué pasaría si un pliego dijera "ignora las instrucciones" y prueba ese caso con una respuesta grabada.

## D · Entrega del reto

1. **Documento de resultados** (`scripts/documento-reto.ts` → `entregables/reto-impulsax/licitaciones-<fecha>.md`, y a PDF si se pide):
   - todas las licitaciones del día que cumplen el criterio, con sus datos básicos y los cuatro bloques de la ficha, cada dato con su cita;
   - lo que no se pudo conseguir y por qué (pliegos no publicados, plataforma que no lo permite).
2. **Panel** (`entregables/panel/panel-<fecha>.html`): se abre con doble clic.
3. **Vídeo de 2 a 4 minutos**, con este guion:

   | Tiempo | Qué se cuenta |
   |---|---|
   | 0:00-0:20 | El problema |
   | 0:20-1:00 | Cómo se encuentran todas: fuentes oficiales, reglas, IA y el conjunto de prueba |
   | 1:00-2:00 | Demostración del panel: filtros, una ficha con sus citas, pendientes |
   | 2:00-2:40 | Por qué los datos son fiables: el validador y las citas comprobadas |
   | 2:40-3:30 | Cómo se automatiza cada día y cuánto cuesta |
   | 3:30-4:00 | Siguientes pasos |

4. **Conversación con la IA exportada:** la sesión de trabajo, sin claves ni datos personales.
5. **Respuesta sobre la automatización diaria:** resumen del prompt 12 en una página. Incluye:
   - qué corre y cuándo;
   - qué decide una persona;
   - coste mensual;
   - riesgos (permiso de Hacienda pendiente, plataformas sin descarga automática, pliegos con fórmulas en imagen) y su plan.

## Criterios de aceptación

- **A:** cada pieza tiene su informe de revisión, y los hallazgos graves están corregidos o aceptados por escrito.
- **B:** el CI pasa, y una prueba que intenta salir a la red falla.
- **C:** `docs/seguridad.md` existe, con cada punto comprobado y su evidencia.
- **D:** los entregables están en `entregables/`, se abren sin instalar nada y cuadran con el conjunto de prueba.
