# Prompt 03 · Conector CODICE de la PLACSP

> **Cuándo:** con el contrato hecho (02) y el informe de la PLACSP (01).
> **Resultado:** lectura en streaming de los ATOM de las sindicaciones 643 (perfiles) y 1044 (agregadas), convertidos en `Licitacion`, con recuento y CLI.
> **En este repositorio:**
> - `src/conectores/codice/` (`atom.ts`, `codice.ts`, `conector.ts`, `recuento.ts`);
> - `src/conectores/placsp_perfiles/` y `placsp_agregadas/`;
> - `scripts/leer-placsp.ts`;
> - `pruebas/conectores/`.

---

Usa el subagente `conector-fuentes`. Solo toca `src/conectores/`, `pruebas/conectores/`, `pruebas/fixtures/` y `scripts/leer-placsp.ts`.

## Contexto

La PLACSP publica sus licitaciones como feeds ATOM con formato CODICE (XML con espacios de nombres `cbc`, `cac`, `cac-place-ext` y `cbc-place-ext`). Dos sindicaciones comparten el formato:

- **643:** perfiles del contratante alojados en la Plataforma.
- **1044:** plataformas autonómicas agregadas, sin contratos menores.

Cómo se publican:
- Cada mes hay un ZIP con decenas de `.atom` de unos 6 MB.
- Cada entrada (`<entry>`) es una **versión** de un expediente: el mismo expediente aparece muchas veces a lo largo del mes (publicación, pliegos, correcciones, adjudicación).
- Las retiradas vienen como `<at:deleted-entry ref=… when=…>`.

Los ZIP se descargan a mano (ver `CLAUDE.md`) y el conector solo lee archivos locales.

## Tarea

1. **`atom.ts`: lectura en streaming.**
   - `leerEnTrozos(ruta)` lee el archivo en trozos de 1 MB.
   - `trocearAtom(trozos)` es un generador asíncrono que corta el texto en fragmentos `entry` o `deleted-entry`, más `cortado` si el archivo termina a mitad de una entrada. Conserva el XML original de cada fragmento (`bruto`).
   - El resultado **no puede depender del tamaño de los trozos**: una etiqueta puede quedar partida entre dos.
   - `listarArchivosAtom(rutas)` acepta archivos y carpetas, quita repetidos y rechaza los `.zip` con un mensaje que diga que hay que descomprimirlos.
2. **`codice.ts`: traducción a `Licitacion`.**
   - `fast-xml-parser` 5 con `removeNSPrefix`, `ignoreAttributes: false` y `parseTagValue: false`: todo como texto, y los importes se convierten a mano.
   - `isArray` para las etiquetas que pueden repetirse aunque vengan una vez: `entry`, `link`, `ValidNoticeInfo`, `ProcurementProjectLot`, `AwardingCriteria`, documentos, CPV…
   - `XMLValidator.validate` en cada fragmento antes de parsearlo.
   - De dónde sale cada campo (escribe la tabla en un comentario):

     | Campo del contrato | Origen en CODICE |
     |---|---|
     | `expediente` | `ContractFolderID` |
     | `estado` | `ContractFolderStatusCode` (fuera de la lista: `desconocido`) |
     | `organo` y su jerarquía | `LocatedContractingParty` / `ParentLocatedParty` |
     | `importes` | `BudgetAmount` (`TaxExclusiveAmount`, `TotalAmount`, `EstimatedOverallContractAmount`) |
     | `cpv` | `RequiredCommodityClassification`, del expediente y de cada lote |
     | `procedimiento` | `TenderingProcess/ProcedureCode` |
     | `plazo` | `TenderSubmissionDeadlinePeriod` (`EndDate`, `EndTime`) |
     | `criteriosFeed` | `AwardingCriteria` |
     | `anuncios` | `ValidNoticeInfo` (`NoticeTypeCode`, `PublicationMediaName`, `IssueDate`) |
     | `documentos` | `LegalDocumentReference` (PCAP), `TechnicalDocumentReference` (PPT), `AdditionalDocumentReference` y `GeneralDocument` |

   - **`primeraPublicacion`** es la fecha del **primer `DOC_CN` publicado en el perfil del contratante**. El DOUE o el BOE pueden publicar antes, y no cuentan. Esa es la fecha que define "publicada el día X".
   - **Plazo:** la PLACSP expresa la hora en hora de la Plataforma (`Europe/Madrid`), también para los órganos de Canarias. Si no hay plazo, `zonaHoraria` también va a `null`.
   - Un importe que falta va a `null`, nunca a 0. Un anuncio sin fecha se conserva con `fecha: null`.
   - `convertirFragmento(fragmento, fuente)` devuelve `EntradaConector`:
     - `licitacion`, validada con `Licitacion.safeParse`;
     - `retirada`;
     - `invalida`, con el error (las rutas de los arrays agrupadas como `[]`) y el `bruto`.
3. **`conector.ts`:** `crearConectorCodice(fuente)` implementa `Conector`. **Emite todas las versiones** en el orden de los archivos, sin quedarse con ninguna: la deduplicación es de la ingesta.
4. **`placsp_perfiles/index.ts` y `placsp_agregadas/index.ts`:** instancian el conector y documentan las URL del ZIP mensual y del feed del día, más las diferencias vistas. Por ejemplo, los anuncios previos de Navarra no traen `ContractFolderID`, así que salen con `expediente: null`, y su enlace apunta a la plataforma de origen.
5. **`recuento.ts`:** la clase `Recuento` aplica la regla de la ingesta:
   - de cada `id` se queda con la versión de `actualizada` más reciente, comparando instantes y no el orden de lectura;
   - descarta la licitación si hay una `deleted-entry` con `when` igual o posterior a esa versión;
   - da totales (entradas, válidas, inválidas con sus motivos, retiradas, únicas) y la cuenta de las publicadas en una fecha.
   - Guarda lo mínimo por licitación, para poder recorrer un mes entero sin agotar la memoria.
6. **`scripts/leer-placsp.ts [--fuente placsp_agregadas] --fecha AAAA-MM-DD <carpetas o .atom>`:** imprime el recuento y, si se pide, escribe `datos/<fuente>/licitaciones-<fecha>.json` con las del día en la forma del contrato.

## Restricciones

- Sin red: ni el conector ni las pruebas descargan nada.
- No se siguen los enlaces `rel="next"` del feed.
- Los fixtures son entradas reales recortadas (`pruebas/fixtures/placsp_*/`), no XML inventado. Incluyen como mínimo:
  - una `deleted-entry`;
  - varias versiones del mismo expediente;
  - una entrada con lotes;
  - un órgano de Canarias;
  - un anuncio previo sin expediente;
  - una entrada de Galicia.

## Criterios de aceptación

Pruebas en `pruebas/conectores/placsp_perfiles.test.ts` y `placsp_agregadas.test.ts`, como mínimo:

- La entrada del fixture de referencia sale igual (`deepEqual`) que `pruebas/fixtures/licitacion-placsp-<expediente>.json`.
- Una muestra real se lee en el orden del archivo: retiradas y versiones válidas.
- Mismo resultado con trozos de 7 bytes que con trozos de 1 MB.
- Una entrada rota o cortada sale como `invalida` y la lectura sigue. Un archivo que no es ATOM también se marca.
- Los CPV de los lotes se suman sin repetir.
- `primeraPublicacion` usa el `DOC_CN` del perfil aunque el DOUE publique antes.
- Plazo de Canarias en `Europe/Madrid`.
- El recuento se queda con la versión más reciente por instante y quita las retiradas posteriores.

**Regresión con el mes real** (noviembre de 2026, ZIP descomprimido), con `scripts/leer-placsp.ts`:

| Sindicación | Entradas | Licitaciones únicas | Publicadas el 24/11 |
|---|---|---|---|
| 643, perfiles | 57.470 | 37.953 | 414 |
| 1044, agregadas | 23.066 | 14.866 | 161 |

Si al repetir la lectura cambia alguna cifra, se explica antes de aceptarla.

`npm run check` en verde.

## Entrega

- Resumen de inválidas por motivo en el mes real.
- Tiempo y memoria máxima de la lectura del mes.
- Lista de campos CODICE que se han dejado fuera, con su motivo.
- Cambios propuestos al contrato, si los hay. No los apliques: los decide la sesión principal.
