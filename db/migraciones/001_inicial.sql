-- 001_inicial.sql: esquema inicial (contrato v0.1.0)
--
-- Cada objeto completo se guarda en una columna jsonb, validado antes con su esquema
-- Zod de src/contrato/. Las columnas sueltas son copias para filtrar, ordenar e indexar.
-- Los valores permitidos de los check coinciden con los enum del contrato:
-- si cambias uno, cambia el otro en la misma migración.

-- Cada ejecución de un conector. Sirve para vigilar que las fuentes siguen enviando datos.
create table ejecuciones (
  id bigint generated always as identity primary key,
  fuente text not null,
  iniciada_en timestamptz not null default now(),
  terminada_en timestamptz,
  estado text not null default 'en_curso' check (estado in ('en_curso', 'ok', 'error')),
  entradas_leidas integer not null default 0,
  nuevas integer not null default 0,
  actualizadas integer not null default 0,
  error text,
  detalle jsonb
);

-- Versión vigente de cada licitación.
create table licitaciones (
  id text primary key, -- `${fuente}:${idOrigen}`
  fuente text not null check (fuente in ('placsp_perfiles', 'placsp_agregadas', 'ted', 'boe', 'galicia', 'otra')),
  id_origen text not null,
  expediente text not null,
  titulo text not null,
  organo text not null,
  estado text not null check (estado in ('PRE', 'PUB', 'EV', 'ADJ', 'RES', 'ANUL', 'desconocido')),
  tipo_contrato text,
  presupuesto_sin_iva numeric(14, 2),
  valor_estimado numeric(14, 2),
  cpv text[] not null default '{}',
  primera_publicacion date,
  plazo_presentacion timestamptz, -- calculado con la zona horaria del órgano
  enlace text,
  retirada boolean not null default false,
  actualizada timestamptz not null,
  datos jsonb not null, -- Licitacion (src/contrato/licitacion.ts)
  creada_en timestamptz not null default now(),
  unique (fuente, id_origen)
);
create index licitaciones_primera_publicacion on licitaciones (primera_publicacion);
create index licitaciones_plazo on licitaciones (plazo_presentacion);
create index licitaciones_cpv on licitaciones using gin (cpv);
create index licitaciones_titulo on licitaciones using gin (to_tsvector('spanish', titulo));

-- Historial: cada cambio que publica la fuente (correcciones, ampliaciones de plazo, anulaciones).
create table licitacion_versiones (
  licitacion_id text not null references licitaciones (id) on delete cascade,
  actualizada timestamptz not null,
  estado text not null,
  datos jsonb not null,
  bruto text, -- entrada original: XML CODICE, JSON de TED…
  ejecucion_id bigint references ejecuciones (id),
  recibida_en timestamptz not null default now(),
  primary key (licitacion_id, actualizada)
);

-- Pliegos y demás documentos del expediente.
create table documentos (
  id bigint generated always as identity primary key,
  licitacion_id text not null references licitaciones (id) on delete cascade,
  tipo text not null check (tipo in ('PCAP', 'PPT', 'anexo', 'general', 'otro')),
  nombre text,
  url text,
  sha256 text, -- identifica el archivo por su contenido
  ruta text, -- dónde está guardado
  descargado_en timestamptz,
  unique (licitacion_id, url)
);

-- Paso 1: relevancia. Puede haber varias por licitación (reglas, IA, corrección humana); vale la última.
create table clasificaciones (
  id bigint generated always as identity primary key,
  licitacion_id text not null references licitaciones (id) on delete cascade,
  decision text not null check (decision in ('si', 'no', 'dudoso')),
  categoria text not null check (categoria in (
    'desarrollo_web', 'software_a_medida', 'mantenimiento_software', 'saas_o_licencias',
    'inteligencia_artificial', 'datos_y_analitica', 'infraestructura_ti', 'no_ti'
  )),
  motivo text not null,
  origen text not null check (origen in ('reglas', 'ia', 'persona')),
  modelo text,
  version_prompt text,
  creada_en timestamptz not null default now()
);
create index clasificaciones_licitacion on clasificaciones (licitacion_id, creada_en desc);

-- Paso 2: ficha del pliego.
create table fichas_pliego (
  id bigint generated always as identity primary key,
  licitacion_id text not null references licitaciones (id) on delete cascade,
  datos jsonb not null, -- FichaPliego (src/contrato/ficha-pliego.ts)
  estado_revision text not null default 'pendiente'
    check (estado_revision in ('pendiente', 'validada', 'con_errores', 'revisada')),
  errores_validacion jsonb not null default '[]',
  modelo text not null,
  version_prompt text not null,
  creada_en timestamptz not null default now(),
  revisada_por text,
  revisada_en timestamptz
);
create index fichas_pliego_licitacion on fichas_pliego (licitacion_id, creada_en desc);

-- Paso 3: encaje con el perfil de la empresa.
create table evaluaciones_encaje (
  id bigint generated always as identity primary key,
  licitacion_id text not null references licitaciones (id) on delete cascade,
  recomendacion text not null check (recomendacion in ('presentarse', 'revisar', 'descartar')),
  datos jsonb not null, -- EvaluacionEncajeIA (src/contrato/encaje.ts)
  modelo text not null,
  version_prompt text not null,
  creada_en timestamptz not null default now()
);
create index evaluaciones_encaje_licitacion on evaluaciones_encaje (licitacion_id, creada_en desc);

-- Lo que decide el equipo en el panel.
create table decisiones (
  id bigint generated always as identity primary key,
  licitacion_id text not null references licitaciones (id) on delete cascade,
  decision text not null check (decision in ('presentarse', 'en_estudio', 'descartar')),
  usuario text not null,
  nota text,
  creada_en timestamptz not null default now()
);
create index decisiones_licitacion on decisiones (licitacion_id, creada_en desc);
