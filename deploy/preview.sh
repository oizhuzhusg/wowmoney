#!/usr/bin/env bash
# Linux private preview only. Each service owns one lock across restarts.
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p cache

supervise() {
    local name=$1 delay=$2
    shift 2
    exec 9>"cache/$name.lock"
    flock -n 9 || exit 0
    echo "$$" >"cache/$name.pid"
    while true; do
        status=0
        python3 -u "$@" || status=$?
        printf '%s %s exited (%s), retry in %ss\n' "$(date -Is)" "$name" "$status" "$delay"
        sleep "$delay"
    done
}

case "${1:-start}" in
    site) unset BLIZZARD_CLIENT_ID BLIZZARD_CLIENT_SECRET
          supervise site 3 server.py ;;
    collector) supervise collector 60 collect.py --watch ;;
    start)
        command -v flock >/dev/null
        command -v python3 >/dev/null
        nohup setsid bash deploy/preview.sh site </dev/null >>cache/server.log 2>&1 &
        if [[ -n ${BLIZZARD_CLIENT_ID:-} && -n ${BLIZZARD_CLIENT_SECRET:-} ]]; then
            nohup setsid bash deploy/preview.sh collector </dev/null >>cache/watch.log 2>&1 &
        else
            echo "Missing Blizzard credentials. Using cached prices." >&2
        fi
        curl --noproxy '*' -fsS --max-time 10 --retry 5 --retry-connrefused \
            --retry-delay 1 -o /dev/null http://127.0.0.1:3000/
        ;;
    *) exit 2 ;;
esac
