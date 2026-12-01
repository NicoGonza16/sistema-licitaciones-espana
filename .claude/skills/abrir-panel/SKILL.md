---
name: abrir-panel
description: Abre el panel local de licitaciones en el navegador. Úsalo cuando alguien pide abrir o ver el panel.
---

Abre el panel siguiendo `docs/ayuda-claude.md` ("Abrir el panel"):

1. Si `node_modules/` no existe, primero ejecuta `node scripts/iniciar.ts --solo-preparar` y explica que es la preparación de la primera vez.
2. Si puedes abrir servidores de vista previa en la app, arranca la configuración **"panel"** de `.claude/launch.json`. Si no, ejecuta `node scripts/iniciar.ts --abrir` en segundo plano, o di a la persona que haga doble clic en `Abrir panel.cmd` (Windows) o `Abrir panel.command` (macOS).
3. Dile que el panel está en **http://127.0.0.1:4173**. Si pidió un día concreto, dale `http://127.0.0.1:4173/?fecha=AAAA-MM-DD`.
4. Recuérdale que "Buscar licitaciones nuevas" trae las de los últimos 10 días, y que para días anteriores está `/cargar-dia`.
