# Usar el sistema desde varios dispositivos de la misma red

El sistema funciona con **un solo backend y una sola base PostgreSQL**. Todos
los dispositivos de la red (PC, notebook, celular, tablet) entran desde el
navegador a la misma dirección y ven **los mismos datos**.

Además, los cambios se reflejan **en vivo** (sin recargar la página): cuando un
dispositivo registra, edita o elimina un estudiante, un horario o un usuario,
los demás reciben el aviso y actualizan la pantalla.

---

## 1. Arrancar el sistema en la computadora principal

Terminal 1:

```bash
cd programa/backend
npm run dev
```

Terminal 2:

```bash
cd programa/frontend
npm run dev
```

También se puede usar el instalador, que arranca los dos:

```bash
cd programa
node setup.js
```

El frontend ahora escucha en todas las interfaces (`host: true`) y muestra:

```text
Local:   http://localhost:5173/
Network: http://192.168.1.22:5173/
```

---

## 2. Averiguar la IP de la computadora principal

| Sistema | Comando |
|---------|---------|
| Linux | `hostname -I` |
| Windows (PowerShell/CMD) | `ipconfig` (buscar “Dirección IPv4”) |
| macOS | `ipconfig getifaddr en0` |

Ejemplo: `192.168.1.22`.

---

## 3. Abrir desde los otros dispositivos

En el navegador del celular/tablet/otra PC, escribir:

```text
http://192.168.1.22:5173
```

> ⚠️ En los otros dispositivos **no** sirve `localhost` ni `127.0.0.1`: eso
> apunta al propio dispositivo. Hay que usar la IP de la computadora principal.

Credenciales:

| Usuario | Contraseña | Rol |
|---------|------------|-----|
| `jairo` | `Flores2026` | ADMINISTRADOR |
| `mauricio` | `Alanes2026` | SECRETARIA |
| `rodrigo` | `Juaniquina2026` | TUTOR |

---

## 4. Qué se comparte y cómo se sincroniza

- **Una sola base de datos** (`bdd_definitiva` en PostgreSQL). No se copia nada
  entre dispositivos: todos consultan al mismo backend.
- **Actualización en vivo por SSE** (`/api/eventos`). Al guardar un cambio, el
  backend avisa a todos los navegadores conectados:
  - Listado y búsqueda de estudiantes: se refrescan solos.
  - Ficha del estudiante: se recarga sola.
  - Panel de inicio: actualiza el total de estudiantes.
  - Usuarios y copias de seguridad: se actualizan solos.
  - Horarios: la vista se actualiza sola. Si estás en modo **Editar**, la app
    **no pisa** tus cambios: muestra un aviso para recargar cuando quieras.
- Las sesiones de login son independientes por dispositivo (cada uno inicia
  sesión con su usuario).

Comprobar el canal en vivo desde una terminal:

```bash
curl -N http://192.168.1.22:5173/api/eventos
```

Queda escuchando y aparece un evento `cambio` cada vez que alguien guarda algo.

---

## 5. Si otro dispositivo no puede conectarse

1. **Misma red**: ambos equipos deben estar en la misma Wi-Fi/LAN (no en la red
   de invitados, que suele aislar los dispositivos).
2. **Firewall del equipo principal**: permitir el puerto **5173**.
   - Linux con UFW: `sudo ufw allow 5173/tcp`
   - Fedora: `sudo firewall-cmd --add-port=5173/tcp --permanent && sudo firewall-cmd --reload`
   - Windows: Panel de control → Firewall de Windows Defender → Permitir una
     aplicación → Node.js (redes privadas).
3. **La IP cambió**: si el router asigna IP dinámica, volver a ejecutar
   `hostname -I` y usar la nueva dirección.
4. **¿El backend está encendido?** La terminal 1 debe seguir abierta.
5. **Probar la API** desde el otro dispositivo:
   `http://192.168.1.22:5173/api/health` debe responder `{"ok":true}`.

---

## 6. Seguridad

- Esta configuración está pensada para una **red local de confianza** (aula,
  casa, institución). Cualquier dispositivo de esa red puede abrir el sistema
  y modificarlo.
- No expongas el puerto 5173 directamente a Internet.
- Si en el futuro se publica en un servidor, conviene agregar autenticación a
  las rutas de la API y HTTPS.

---

## 7. Limitaciones conocidas

- Si **dos personas editan la misma ficha exactamente al mismo tiempo**, gana
  el último que guarda (no hay bloqueo de edición).
- En horarios sí hay aviso en modo edición y el backend rechaza choques de
  docente/aula/curso, pero eso no impide que dos personas editen a la vez:
  simplemente la segunda recibe el aviso y decide cuándo recargar.
