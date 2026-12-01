# Correo a Hacienda: permiso para leer los datos abiertos y los pliegos de forma automática

**Para:** datos.abiertos@hacienda.gob.es (Subdirección General de Coordinación de la Información, Datos, Servicios Web y Transparencia)
**Asunto:** Consulta sobre el acceso automatizado a la sindicación de la PLACSP y a los pliegos publicados

Envíalo tú, desde tu correo. Antes, rellena lo que está entre corchetes.

---

Buenos días:

Estoy desarrollando una herramienta para [nombre de la empresa o "uso profesional"] que detecta cada día las licitaciones publicadas en la Plataforma de Contratación del Sector Público y ayuda a estudiar sus pliegos. Para obtener los datos usamos las distribuciones de datos abiertos que publican datos.gob.es y la página de datos abiertos del Ministerio:

- licitaciones de perfiles del contratante (sindicación 643);
- licitaciones de plataformas agregadas (sindicación 1044).

Hemos visto que el robots.txt de contrataciondelestado.es y de contrataciondelsectorpublico.gob.es prohíbe el acceso automatizado (`Disallow: /`). Para respetarlo, ahora mismo descargamos a mano los ZIP mensuales y los pliegos. Antes de automatizar nada, quería consultarles:

1. **Feed ATOM:** ¿podemos leer de forma automatizada el feed de las sindicaciones 643 y 1044 y seguir sus enlaces `next` para obtener las actualizaciones del día?
2. **Pliegos:** ¿podemos descargar de forma automatizada los documentos de pliegos (PCAP, PPT y anexos) que enlaza el propio feed (`/FileSystem/servlet/GetDocumentByIdServlet`), solo de las licitaciones que nos interesan?
3. Si no es posible, ¿existe una API o una vía de datos abiertos para los documentos de pliegos?

Las condiciones de uso que proponemos:

- unas [20-60] descargas de documentos al día, como mucho;
- una petición cada [5] segundos;
- en horario nocturno si lo prefieren;
- con un User-Agent que identifica la herramienta.

Por supuesto, nos ajustaremos a las condiciones que nos indiquen.

Muchas gracias.

Un saludo,
[Nombre y apellidos]
[Empresa, si aplica]
[Correo de contacto]
