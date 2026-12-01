-- 002_expediente_opcional.sql (contrato v0.3.0)
--
-- Los anuncios previos (estado PRE) que llegan por plataformas agregadas, como los de Navarra,
-- no traen número de expediente. Se guardan igualmente: avisan de licitaciones futuras.
alter table licitaciones alter column expediente drop not null;
