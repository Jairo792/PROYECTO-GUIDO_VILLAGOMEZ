import { useEffect, useRef } from 'react';
import { obtenerSesion } from './auth';

export interface CambioRemoto {
  recurso: string;
  accion?: string;
  id?: number | string;
  [clave: string]: unknown;
}

/**
 * Se suscribe a /api/eventos (SSE). Cuando otro dispositivo de la red guarda
 * un cambio, se ejecuta `alCambiar` para que la pantalla se actualice sola.
 *
 * `recursos` acepta 'estudiantes', 'horarios', 'usuarios', 'datos',
 * 'respaldo' o '*' para todos.
 */
export function useCambiosRemotos(
  recursos: string[],
  alCambiar: (cambio: CambioRemoto) => void,
  activo = true
) {
  const callbackRef = useRef(alCambiar);
  callbackRef.current = alCambiar;
  const clave = recursos.join(',');

  useEffect(() => {
    if (!activo) return;
    const token = obtenerSesion()?.token;
    if (!token) return;
    const lista = clave.split(',').filter(Boolean);
    const fuente = new EventSource(`/api/eventos?token=${encodeURIComponent(token)}`);

    const manejar = (evento: MessageEvent) => {
      try {
        const cambio = JSON.parse(evento.data) as CambioRemoto;
        if (!cambio?.recurso) return;
        if (lista.includes('*') || lista.includes(cambio.recurso)) {
          callbackRef.current(cambio);
        }
      } catch {
        /* evento sin JSON: se ignora */
      }
    };

    fuente.addEventListener('cambio', manejar as EventListener);
    return () => {
      fuente.removeEventListener('cambio', manejar as EventListener);
      fuente.close();
    };
  }, [clave, activo]);
}
