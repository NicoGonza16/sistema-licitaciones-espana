---
name: problema
description: Prepara un resumen de un fallo del programa, sin datos personales, para pedir ayuda a quien lo mantiene. Úsalo cuando algo no funciona.
---

Ayuda a la persona con el problema que describe: $ARGUMENTS

1. Pregunta qué estaba haciendo y qué esperaba, si no lo ha dicho.
2. Reúne, ejecutándolo tú:
   - el sistema operativo;
   - `node --version` y `npm --version`;
   - si existen `node_modules/` y `datos/`;
   - el resumen de `npm run check` (cuántas pruebas pasan y cuáles fallan);
   - el último error que haya salido.
3. Intenta resolverlo con las tareas de `docs/ayuda-claude.md`:
   - componentes sin instalar: `node scripts/iniciar.ts --solo-preparar`;
   - Node.js antiguo: instalar la versión LTS;
   - el panel no abre: usar `http://127.0.0.1:4173`, no `localhost`, y comprobar que la ventana negra sigue abierta.

   No cambies el código.
4. Si no se resuelve, escribe un texto breve para copiar y enviar con: qué pasa, qué se intentó, versiones y el error. Antes de mostrarlo:
   - cambia por `~` la carpeta de usuario de las rutas (por ejemplo `C:\Users\<nombre>` o `/Users/<nombre>`);
   - quita correos, nombres y cualquier clave.

   **Nunca** incluyas ni leas el contenido de `.env`.
