---
name: empezar
description: Comprueba e instala lo necesario para usar el panel de licitaciones la primera vez (Node.js, componentes y pruebas). Úsalo cuando alguien abre la carpeta por primera vez o dice "ayúdame a empezar".
---

Ayuda a la persona a dejar el programa listo. Sigue `docs/ayuda-claude.md` (lenguaje sencillo; tú ejecutas los comandos).

1. Ejecuta `node --version`.
   - Si no existe o es anterior a la 24: explica que hay que instalar Node.js **LTS** desde https://nodejs.org con las opciones que vienen marcadas, cerrar Claude y volver a abrir esta carpeta. Para aquí.
2. Di que vas a preparar el programa (la primera vez tarda un par de minutos y necesita internet) y ejecuta `node scripts/iniciar.ts --solo-preparar`.
3. Ejecuta `npm run check` y resume el resultado en una frase ("todo funciona: pasan las N pruebas"). Si algo falla, explícalo sin jerga y propone `/problema`.
4. Termina ofreciendo dos cosas: abrir el panel (`/abrir-panel`) y, si quiere el análisis con IA, cómo poner su clave. Para la clave: que ella misma copie `.env.example` como `.env` y pegue la clave con el Bloc de notas o TextEdit. **Nunca** le pidas la clave por el chat ni leas `.env`.
