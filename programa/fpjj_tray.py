#!/usr/bin/env python3
"""Indicador de bandeja para FPJJ-Seguimiento2.

Muestra un icono en la barra superior de GNOME (zona de indicadores) con un
menú para encender/apagar el sistema y ver la URL donde corre.
"""
import os
import signal
import subprocess
import sys

import dbus
import dbus.service
import dbus.mainloop.glib
from gi.repository import GLib

APP_DIR = os.path.expanduser('~/Music/FPJJ-Seguimiento2-SW/FPJJ/programa')
SCRIPT = os.path.join(APP_DIR, 'control.sh')

SNI_IFACE = 'org.kde.StatusNotifierItem'
MENU_IFACE = 'com.canonical.dbusmenu'
PROPS_IFACE = 'org.freedesktop.DBus.Properties'

ID_ROOT = 0
ID_ESTADO = 1
ID_URL = 2
ID_SEP = 3
ID_ENCENDER = 4
ID_APAGAR = 5
ID_ABRIR = 6
ID_REINICIAR = 7

VERDE = (0x2e, 0xc2, 0x7e)
GRIS = (0x9a, 0x99, 0x96)
AMARILLO = (0xf5, 0xc2, 0x11)


def ejecutar(*args, esperar=True):
    cmd = ['bash', SCRIPT, *args]
    if esperar:
        try:
            return subprocess.run(cmd, capture_output=True, text=True,
                                  timeout=30).stdout.strip()
        except Exception:
            return ''
    subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return ''


def notificar(titulo, cuerpo):
    subprocess.Popen(
        ['notify-send', '-a', 'FPJJ Seguimiento', '-i', 'fpjj', '-t', '12000',
         '-r', '9100', titulo, cuerpo],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def icono_pixmap(color, tam=22):
    """Círculo relleno del color del estado (ARGB32, orden de red)."""
    r, g, b = color
    cx = cy = (tam - 1) / 2.0
    radio = tam / 2.0 - 1.5
    datos = bytearray()
    for y in range(tam):
        for x in range(tam):
            dist = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if dist <= radio:
                datos += bytes((255, r, g, b))
            elif dist <= radio + 1.0:
                alfa = int(255 * (radio + 1.0 - dist))
                datos += bytes((alfa, r, g, b))
            else:
                datos += bytes((0, 0, 0, 0))
    return dbus.Array(
        [dbus.Struct((dbus.Int32(tam), dbus.Int32(tam),
                      dbus.Array([dbus.Byte(c) for c in datos], signature='y')),
                     signature='iiay')],
        signature='(iiay)')


class Estado:
    def __init__(self):
        self.estado = 'APAGADO'
        self.urls = ['http://localhost:5173']
        self.pendiente = None
        self.revision = 1
        self.actualizar_estado()

    @property
    def encendido(self):
        return self.estado == 'ENCENDIDO'

    @property
    def url(self):
        return self.urls[0]

    @property
    def url_red(self):
        """Primera URL que no sea localhost (la que sirve para otros equipos)."""
        for u in self.urls:
            if 'localhost' not in u and '127.0.0.1' not in u:
                return u
        return self.url

    def color(self):
        if self.estado == 'ENCENDIDO':
            return VERDE
        if self.estado == 'PARCIAL':
            return AMARILLO
        return GRIS

    def actualizar_estado(self):
        nuevo = ejecutar('status') or 'APAGADO'
        self.estado = ('ENCENDIDO' if nuevo.startswith('ENCENDIDO')
                       else 'PARCIAL' if nuevo.startswith('PARCIAL')
                       else 'APAGADO')
        # La IP de la red puede cambiar (Wi-Fi, hotspot, etc.): se vuelve a
        # consultar en cada revisión para no mostrar una dirección vieja.
        salida = ejecutar('url').splitlines()
        urls = [u for u in salida if u.startswith('http')]
        if urls:
            self.urls = urls
        return self.estado


ESTADO = Estado()


class StatusNotifierItem(dbus.service.Object):
    def __init__(self, bus):
        super().__init__(bus, '/StatusNotifierItem')

    def _prop(self, nombre):
        e = ESTADO
        icono = {'ENCENDIDO': 'fpjj-on', 'PARCIAL': 'fpjj-parcial'}.get(
            e.estado, 'fpjj-off')
        valores = {
            'Category': dbus.String('ApplicationStatus'),
            'Id': dbus.String('fpjj-seguimiento'),
            'Title': dbus.String('FPJJ Seguimiento'),
            'Status': dbus.String('Active'),
            'WindowId': dbus.Int32(0),
            'IconName': dbus.String(icono),
            'IconPixmap': icono_pixmap(e.color()),
            'OverlayIconName': dbus.String(''),
            'OverlayIconPixmap': dbus.Array([], signature='(iiay)'),
            'AttentionIconName': dbus.String(''),
            'AttentionIconPixmap': dbus.Array([], signature='(iiay)'),
            'AttentionMovieName': dbus.String(''),
            'ItemIsMenu': dbus.Boolean(True),
            'Menu': dbus.ObjectPath('/Menu'),
        }
        if nombre == 'ToolTip':
            cuerpo = (f'Encendido en {e.url_red}' if e.encendido
                      else 'Apagado — clic para encender')
            return dbus.Struct(
                (dbus.String('fpjj'), dbus.Array([], signature='(iiay)'),
                 dbus.String('FPJJ Seguimiento'), dbus.String(cuerpo)),
                signature='sa(iiay)ss')
        if nombre not in valores:
            raise dbus.exceptions.DBusException(
                f'No existe la propiedad {nombre}',
                name='org.freedesktop.DBus.Error.InvalidArgs')
        return valores[nombre]

    @dbus.service.method(PROPS_IFACE, in_signature='ss', out_signature='v')
    def Get(self, interfaz, nombre):
        return self._prop(nombre)

    @dbus.service.method(PROPS_IFACE, in_signature='s', out_signature='a{sv}')
    def GetAll(self, interfaz):
        salida = {}
        for nombre in ('Category', 'Id', 'Title', 'Status', 'IconName',
                       'IconPixmap', 'ItemIsMenu', 'Menu', 'ToolTip'):
            salida[nombre] = self._prop(nombre)
        return salida

    @dbus.service.method(PROPS_IFACE, in_signature='ssv')
    def Set(self, interfaz, nombre, valor):
        pass

    @dbus.service.signal(PROPS_IFACE, signature='sa{sv}as')
    def PropertiesChanged(self, interfaz, cambiadas, invalidadas):
        pass

    @dbus.service.method(SNI_IFACE, in_signature='ii')
    def Activate(self, x, y):
        pass

    @dbus.service.method(SNI_IFACE, in_signature='ii')
    def SecondaryActivate(self, x, y):
        pass

    @dbus.service.method(SNI_IFACE, in_signature='ii')
    def ContextMenu(self, x, y):
        pass

    @dbus.service.method(SNI_IFACE, in_signature='is')
    def Scroll(self, delta, orientacion):
        pass

    @dbus.service.signal(SNI_IFACE, signature='')
    def NewIcon(self):
        pass

    @dbus.service.signal(SNI_IFACE, signature='')
    def NewToolTip(self):
        pass

    def refrescar(self):
        self.PropertiesChanged(SNI_IFACE, {
            'IconName': dbus.String(
                {'ENCENDIDO': 'fpjj-on', 'PARCIAL': 'fpjj-parcial'}.get(
                    ESTADO.estado, 'fpjj-off')),
            'IconPixmap': icono_pixmap(ESTADO.color()),
            'ToolTip': self._prop('ToolTip'),
        }, [])
        self.NewIcon()
        self.NewToolTip()


class Menu(dbus.service.Object):
    def __init__(self, bus):
        super().__init__(bus, '/Menu')

    def _item(self, id_, props):
        return dbus.Struct(
            (dbus.Int32(id_), dbus.Dictionary(props, signature='sv'),
             dbus.Array([], signature='v')),
            signature='ia{sv}av', variant_level=1)

    def _props(self, id_):
        e = ESTADO
        activo = e.encendido
        if id_ == ID_ESTADO:
            return {'label': dbus.String(f'Estado: {e.estado}'),
                    'enabled': dbus.Boolean(False)}
        if id_ == ID_URL:
            return {'label': dbus.String(e.url_red if activo else 'Sistema apagado'),
                    'enabled': dbus.Boolean(activo)}
        if id_ == ID_SEP:
            return {'type': dbus.String('separator')}
        if id_ == ID_ENCENDER:
            return {'label': dbus.String('Encender'),
                    'enabled': dbus.Boolean(not activo)}
        if id_ == ID_APAGAR:
            return {'label': dbus.String('Apagar'),
                    'enabled': dbus.Boolean(activo)}
        if id_ == ID_ABRIR:
            return {'label': dbus.String('Abrir en el navegador'),
                    'enabled': dbus.Boolean(activo)}
        if id_ == ID_REINICIAR:
            return {'label': dbus.String('Reiniciar'),
                    'enabled': dbus.Boolean(True)}
        return {}

    def _layout(self):
        hijos = [ID_ESTADO, ID_URL, ID_SEP, ID_ENCENDER, ID_APAGAR,
                 ID_ABRIR, ID_REINICIAR]
        return dbus.Array([self._item(i, self._props(i)) for i in hijos],
                          signature='v')

    @dbus.service.method(MENU_IFACE, in_signature='iias', out_signature='u(ia{sv}av)')
    def GetLayout(self, parent_id, profundidad, props):
        return dbus.UInt32(ESTADO.revision), dbus.Struct(
            (dbus.Int32(parent_id), dbus.Dictionary({}, signature='sv'),
             self._layout()), signature='ia{sv}av')

    @dbus.service.method(MENU_IFACE, in_signature='aias', out_signature='a(ia{sv})')
    def GetGroupProperties(self, ids, props):
        lista = [int(i) for i in ids] or [ID_ROOT]
        return dbus.Array(
            [dbus.Struct((dbus.Int32(i),
                          dbus.Dictionary(self._props(i), signature='sv')),
                         signature='ia{sv}') for i in lista],
            signature='(ia{sv})')

    @dbus.service.method(MENU_IFACE, in_signature='is', out_signature='v')
    def GetProperty(self, id_, nombre):
        valor = self._props(int(id_)).get(nombre, '')
        if isinstance(valor, (dbus.Boolean, dbus.String)):
            return valor
        return dbus.String(str(valor), variant_level=1)

    @dbus.service.method(MENU_IFACE, in_signature='isvu')
    def Event(self, id_, evento, datos, tiempo):
        if str(evento) != 'clicked':
            return
        id_ = int(id_)
        if id_ == ID_ENCENDER:
            ESTADO.pendiente = 'start'
            ejecutar('start', esperar=False)
        elif id_ == ID_APAGAR:
            ESTADO.pendiente = 'stop'
            ejecutar('stop', esperar=False)
        elif id_ in (ID_URL, ID_ABRIR):
            subprocess.Popen(['xdg-open', ESTADO.url],
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        elif id_ == ID_REINICIAR:
            ESTADO.pendiente = 'start'
            ejecutar('restart', esperar=False)

    @dbus.service.method(MENU_IFACE, in_signature='a(isvu)', out_signature='ai')
    def EventGroup(self, eventos):
        for id_, evento, datos, tiempo in eventos:
            self.Event(id_, evento, datos, tiempo)
        return dbus.Array([], signature='i')

    @dbus.service.method(MENU_IFACE, in_signature='i', out_signature='b')
    def AboutToShow(self, id_):
        return dbus.Boolean(True)

    @dbus.service.method(MENU_IFACE, in_signature='ai', out_signature='aiai')
    def AboutToShowGroup(self, ids):
        return (dbus.Array([], signature='i'), dbus.Array([], signature='i'))

    @dbus.service.signal(MENU_IFACE, signature='ui')
    def LayoutUpdated(self, revision, parent):
        pass


def vigilar_estado(sni, menu):
    previo = ESTADO.estado
    previas_urls = list(ESTADO.urls)
    ESTADO.actualizar_estado()
    cambio_urls = ESTADO.urls != previas_urls
    if ESTADO.estado != previo or cambio_urls:
        ESTADO.revision += 1
        sni.refrescar()
        menu.LayoutUpdated(ESTADO.revision, 0)

    if ESTADO.estado != previo:
        if ESTADO.pendiente == 'start' and ESTADO.estado == 'ENCENDIDO':
            cuerpo = f'Local: {ESTADO.url}\nRed:   {ESTADO.url_red}'
            notificar('Sistema encendido', cuerpo)
            ESTADO.pendiente = None
        elif ESTADO.pendiente == 'stop' and ESTADO.estado == 'APAGADO':
            notificar('Sistema apagado', 'El sistema ya no está corriendo.')
            ESTADO.pendiente = None
    return True


def registrar(bus, nombre):
    """Registra el icono en la bandeja; devuelve True si lo logró."""
    try:
        watcher = bus.get_object('org.kde.StatusNotifierWatcher',
                                 '/StatusNotifierWatcher')
        dbus.Interface(watcher, 'org.kde.StatusNotifierWatcher') \
            .RegisterStatusNotifierItem(nombre.get_name())
        print('FPJJ: registrado en la barra', flush=True)
        return True
    except Exception as e:
        print(f'FPJJ: esperando a la bandeja ({e})', file=sys.stderr)
        return False


def main():
    # Una sola instancia: si ya hay otra, salir sin ruido.
    import fcntl
    candado = os.open(
        os.path.join(os.environ.get('XDG_RUNTIME_DIR', '/tmp'),
                     'fpjj-tray.lock'),
        os.O_CREAT | os.O_RDWR, 0o600)
    try:
        fcntl.flock(candado, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print('FPJJ: ya hay un indicador en ejecución', file=sys.stderr)
        return

    dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
    bus = dbus.SessionBus()

    nombre = dbus.service.BusName(
        f'org.kde.StatusNotifierItem-{os.getpid()}-1', bus)

    sni = StatusNotifierItem(bus)
    menu = Menu(bus)

    def intentar():
        if registrar(bus, nombre):
            return False
        return True

    # Reintenta al arrancar y cada vez que aparezca/reinicie la bandeja.
    if not registrar(bus, nombre):
        GLib.timeout_add_seconds(2, intentar)
    bus.watch_name_owner('org.kde.StatusNotifierWatcher',
                         lambda _conn: registrar(bus, nombre))

    loop = GLib.MainLoop()
    GLib.timeout_add_seconds(2, vigilar_estado, sni, menu)

    GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, signal.SIGTERM, loop.quit)
    GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, signal.SIGINT, loop.quit)

    print('FPJJ: indicador listo', flush=True)
    loop.run()


if __name__ == '__main__':
    main()
