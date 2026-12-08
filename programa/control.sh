#!/usr/bin/env bash
# Control del sistema FPJJ - Seguimiento (backend + frontend)
# Uso: ./control.sh {start|stop|restart|status|open|toggle}
set -uo pipefail

BASE="$HOME/Music/FPJJ-Seguimiento2-SW/FPJJ/programa"
BE_DIR="$BASE/backend"
FE_DIR="$BASE/frontend"
STATE="${XDG_RUNTIME_DIR:-/tmp}/fpjj-seguimiento"
URL="http://localhost:5173"
BE_PORT=4000
FE_PORT=5173

mkdir -p "$STATE"

# Serializa start/stop para que no se pisen si se pulsa rápido.
tomar_lock() {
  exec 9>>"$STATE/lock"
  flock 9
}

puerto_activo() { (exec 3<>/dev/tcp/127.0.0.1/"$1") 2>/dev/null; }

matar_pidfile() {
  local f="$1"
  [ -f "$f" ] || return 0
  local pid
  pid="$(cat "$f" 2>/dev/null)"
  if [ -n "${pid:-}" ] && kill -0 "$pid" 2>/dev/null; then
    kill -TERM -"$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
    for _ in $(seq 1 30); do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
    kill -KILL -"$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null
  fi
  rm -f "$f"
}

start() {
  tomar_lock
  if ! pg_isready -h localhost -p 5432 >/dev/null 2>&1; then
    echo "AVISO: PostgreSQL no responde en localhost:5432" >&2
  fi

  if ! puerto_activo "$BE_PORT"; then
    ( cd "$BE_DIR" && exec setsid nohup npm start >"$STATE/backend.log" 2>&1 ) 9>&- &
    echo $! >"$STATE/backend.pid"
  fi

  if ! puerto_activo "$FE_PORT"; then
    ( cd "$FE_DIR" && exec setsid nohup npm run dev -- --host 0.0.0.0 >"$STATE/frontend.log" 2>&1 ) 9>&- &
    echo $! >"$STATE/frontend.pid"
  fi

  for _ in $(seq 1 60); do
    puerto_activo "$BE_PORT" && puerto_activo "$FE_PORT" && break
    sleep 0.5
  done

  status
}

stop() {
  tomar_lock
  matar_pidfile "$STATE/frontend.pid"
  matar_pidfile "$STATE/backend.pid"
  # limpieza por si quedó algo huérfano en esos puertos
  for p in "$BE_PORT" "$FE_PORT"; do
    if puerto_activo "$p"; then
      fuser -k -TERM "$p"/tcp >/dev/null 2>&1
    fi
  done
  sleep 0.5
  status
}

status() {
  local be=0 fe=0
  puerto_activo "$BE_PORT" && be=1
  puerto_activo "$FE_PORT" && fe=1
  if [ "$be" = 1 ] && [ "$fe" = 1 ]; then
    echo "ENCENDIDO"
  elif [ "$be" = 0 ] && [ "$fe" = 0 ]; then
    echo "APAGADO"
  else
    echo "PARCIAL (backend:$be frontend:$fe)"
  fi
}

print_url() {
  echo "$URL"
  local ip por_defecto restantes

  # IP que realmente usa el equipo para salir a la red (la más confiable).
  por_defecto="$(ip -4 route get 1.1.1.1 2>/dev/null \
    | awk '{for (i=1;i<=NF;i++) if ($i=="src") {print $(i+1); exit}}')"

  # Resto de IPv4 de la LAN, sin loopback ni interfaces virtuales/docker.
  restantes="$(ip -4 -o addr show scope global 2>/dev/null | while read -r linea; do
    iface="$(echo "$linea" | awk '{print $2}')"
    dir="$(echo "$linea" | awk '{print $4}' | cut -d/ -f1)"
    case "$iface" in
      docker*|br-*|veth*|virbr*|tun*|tap*|zt*|wg*) continue ;;
    esac
    case "$dir" in
      127.*|169.254.*) continue ;;
    esac
    echo "$dir"
  done)"

  {
    [ -n "${por_defecto:-}" ] && echo "$por_defecto"
    echo "$restantes"
  } | awk 'NF && !visto[$0]++' | while read -r ip; do
    echo "http://$ip:$FE_PORT"
  done
  return 0
}

case "${1:-status}" in
  start)   start ;;
  stop)    stop ;;
  restart) stop >/dev/null; start ;;
  status)  status ;;
  url)     print_url ;;
  open)    xdg-open "$URL" >/dev/null 2>&1 & ;;
  toggle)
    if [ "$(status)" = "ENCENDIDO" ]; then stop; else start; fi
    ;;
  *)
    echo "Uso: $0 {start|stop|restart|status|open|toggle}" >&2
    exit 2
    ;;
esac

exit 0
