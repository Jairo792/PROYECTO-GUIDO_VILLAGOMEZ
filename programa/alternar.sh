#!/usr/bin/env bash
# Alterna el sistema FPJJ y muestra la URL en una notificación
DIR="$HOME/Music/FPJJ-Seguimiento2-SW/FPJJ/programa"
"$DIR/control.sh" toggle >/dev/null 2>&1
ESTADO="$("$DIR/control.sh" status)"

if [ "$ESTADO" = "ENCENDIDO" ]; then
  LOCAL="$("$DIR/control.sh" url | sed -n '1p')"
  RED="$("$DIR/control.sh" url | sed -n '2p')"
  if [ -n "$RED" ]; then
    MSG="Local: $LOCAL
Red:   $RED"
  else
    MSG="Local: $LOCAL"
  fi
  TITULO="Sistema encendido"
else
  TITULO="Sistema apagado"
  MSG="Estado: $ESTADO"
fi

notify-send -a "FPJJ Seguimiento" -t 12000 -r 9100 "$TITULO" "$MSG"
