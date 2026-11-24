import { EventEmitter } from 'node:events';

// Bus interno de cambios. Cada vez que se guarda/elimina algo, las rutas
// avisan acá y todos los navegadores conectados (de cualquier dispositivo de
// la red) reciben el evento por /api/eventos (Server-Sent Events).
const bus = new EventEmitter();
bus.setMaxListeners(0);

export function emitirCambio(recurso, detalle = {}) {
  bus.emit('cambio', {
    recurso,
    ...detalle,
    fecha: new Date().toISOString(),
  });
}

export function suscribirCambios(oyente) {
  bus.on('cambio', oyente);
  return () => bus.off('cambio', oyente);
}
