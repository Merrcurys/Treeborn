#!/usr/bin/env bash
set -euo pipefail

# Приложение должно пережить инициализацию окна и завершиться по SIGTERM.
"$@" &
pid=$!
sleep 8
kill -0 "$pid"
kill "$pid"
wait "$pid" || [[ $? == 143 ]]
