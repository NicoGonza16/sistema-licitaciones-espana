# Prompt 04 · Conjunto de prueba ("oro")

> **Cuándo:** con el conector leyendo un día completo (03), antes de escribir el clasificador.
> **Resultado:** la lista correcta de un día, revisada por una persona, con el motivo de cada decisión. Con ella se mide todo lo demás.
> **En este repositorio:**
> - `pruebas/oro/2026-11-24.json` (18 licitaciones: 13 principales y 5 de frontera; provisional);
> - `src/contrato/oro.ts`;
> - `scripts/lista-pliegos.ts`.

---

## Contexto

Sin una lista correcta no se puede saber si el sistema funciona. La métrica que importa es la **cobertura**: una licitación buena que se escapa es una oportunidad perdida, y una que entra de más solo cuesta un minuto de revisión.

El conjunto de prueba es esa lista para un día concreto. La hace una persona, con ayuda, y cada inclusión o exclusión dudosa lleva su motivo escrito.

## Tarea

1. **Define el criterio** (va en `criterio` del archivo):
   - **tema:** desarrollo web, software a medida, mantenimiento de software, SaaS o licencias, IA, datos;
   - **importe máximo sin IVA:** por ejemplo, 70.000 €;
   - **qué fecha cuenta:** primer anuncio de licitación (`DOC_CN`) en el perfil del contratante ese día. Las republicadas de días anteriores no cuentan;
   - **fuentes cubiertas:** `placsp_perfiles` y `placsp_agregadas`.
2. **Saca el universo del día** con `scripts/leer-placsp.ts --fecha <día>` en las dos fuentes. Anota los totales: 414 y 161 el 24/11/2026.
3. **Candidatas, en dos pasadas:**
   - **Generosa:** reglas de CPV y palabras clave más el importe, para no perder nada evidente.
   - **A mano:** repasa los títulos de **todas** las licitaciones del día por debajo del importe, no solo las candidatas. Así salen las mal codificadas (CPV de comunicación, formación o servicios generales que esconden un desarrollo).
4. **Clasifica cada candidata:**
   - **principal:** software o IA que una consultora pequeña puede ejecutar;
   - **frontera:** mixta con hardware o telecomunicaciones, o un servicio digital que no es software. Se mide aparte;
   - **fuera:** no entra en la lista, pero los casos que alguien podría discutir se explican en `notas`. Por ejemplo, hardware solo, importe por encima del límite o primer anuncio anterior al día.

   Cada licitación lleva:
   - `motivo`, en una frase;
   - `idOrigen`, `expediente`, `organo`, `titulo`, `enlace` y `presupuestoSinIva`, copiados del feed;
   - `pliegosNoDisponibles` si los pliegos no se pueden conseguir (por ejemplo, la plataforma no los publica o el robots.txt lo impide).
5. **Página de descarga manual:** `scripts/lista-pliegos.ts --oro <oro.json> --placsp_agregadas <atom> --salida <html>` genera un HTML con los enlaces a la ficha y a cada pliego del feed, para que una persona los descargue en el navegador.
6. **Estado:** `provisional` mientras solo se haya revisado con los datos del feed; `verificado` cuando se hayan leído los pliegos y confirmado tema e importe.

## Restricciones

- El conjunto lo decide una persona. La IA puede proponer, pero cada inclusión la confirma alguien y queda su motivo.
- Es un archivo de pruebas: no se "ajusta" para que el clasificador salga bien. Si el clasificador falla, se arregla el clasificador. Si el conjunto estaba mal, se corrige con una nota que diga qué cambió y por qué.
- Los casos difíciles se quedan aunque bajen las métricas: son los que demuestran el valor del clasificador con IA.

## Criterios de aceptación

- El archivo cumple `ConjuntoOro`, sin `idOrigen` repetidos (`pruebas/contrato.test.ts`).
- La prueba fija el reparto por nivel y fuente. El 24/11/2026: principal 6 + 7 y frontera 2 + 3 (perfiles + agregadas).
- Cada `idOrigen` del conjunto existe en `datos/<fuente>/licitaciones-<fecha>.json` de ese día.
- `notas` explica:
  - cómo se revisó;
  - los criterios de nivel;
  - los casos que las reglas no detectan (el 24/11: `300/2026/00590`, clubs de lectura, y `2026-02`, Mobility Lab con CPV 79340000);
  - las excluidas que encajan por tema pero no por fecha (republicadas);
  - las limitaciones de la fuente (en agregadas no viene el importe con IVA).

## Entrega

- El archivo de oro.
- Una tabla con las candidatas descartadas y su motivo.
- La página de enlaces para descargar los pliegos a mano.
- Plan para pasar a `verificado`: qué pliegos faltan y quién los descarga.
- Propuesta de un segundo día de otra semana, para que el conjunto no dependa de un solo día.
