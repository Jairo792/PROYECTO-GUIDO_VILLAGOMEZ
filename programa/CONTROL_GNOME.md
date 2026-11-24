# Botón en GNOME para encender / apagar el sistema

Hay dos formas de tenerlo. La que está activa ahora mismo es el **icono de
bandeja** (aparece en la barra superior sin cerrar sesión).

## 1. Icono en la barra superior (activo)

Servicio de usuario:

```bash
systemctl --user status fpjj-tray --no-pager   # ver estado
systemctl --user restart fpjj-tray             # reiniciar
systemctl --user disable --now fpjj-tray       # quitar
```

También queda activo al iniciar sesión (`~/.config/systemd/user/fpjj-tray.service`).

Qué hace:

- Icono en la barra: **verde con ▶** = encendido, **gris con ■** = apagado,
  **amarillo** = a medias.
- Al pasar el ratón muestra la URL: `Encendido en http://localhost:5173`.
- Clic en el icono abre el menú:
  - `Estado: ENCENDIDO / APAGADO`
  - `http://localhost:5173` (clic = abrir en el navegador)
  - `Encender`, `Apagar`, `Abrir en el navegador`, `Reiniciar`
- Al **encender** aparece una notificación con las dos URLs:

  ```text
  Sistema encendido
  Local: http://localhost:5173
  Red:   http://192.168.1.22:5173
  ```

Programa: `programa/fpjj_tray.py`

## 2. Extensión nativa del panel (opcional, requiere cerrar sesión)

Está instalada pero **desactivada** para no duplicar el botón:

```text
~/.local/share/gnome-shell/extensions/fpjj-control@jj.local/
```

Si la prefieres (clic izquierdo directo, sin menú, y URL escrita en la barra):

```bash
systemctl --user disable --now fpjj-tray        # quita el icono de bandeja
gnome-extensions enable fpjj-control@jj.local   # activa la extensión
# y cerrar sesión / volver a entrar (GNOME solo carga extensiones al entrar)
```

## 3. Iconos del menú de aplicaciones y del dock

- **FPJJ Seguimiento** (también fijado en el dock) → enciende o apaga y muestra
  la URL en una notificación.
- **Abrir FPJJ Seguimiento** → enciende si hace falta y abre el navegador.

Están en `~/.local/share/applications/`.

## 4. Script de control

```bash
cd ~/Music/FPJJ-Seguimiento2-SW/FPJJ/programa
./control.sh start      # encender
./control.sh stop       # apagar
./control.sh restart    # reiniciar
./control.sh status     # ENCENDIDO / APAGADO / PARCIAL
./control.sh toggle     # alternar
./control.sh url        # muestra la URL local y la de red
./control.sh open       # abrir en el navegador
```

Registros (logs):

```text
$XDG_RUNTIME_DIR/fpjj-seguimiento/backend.log
$XDG_RUNTIME_DIR/fpjj-seguimiento/frontend.log
```

Requisitos: PostgreSQL debe estar corriendo (`pg_isready -h localhost`).
