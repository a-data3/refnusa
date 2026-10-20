#!/usr/bin/env bash
# Refnusa deploy kit for the Tencent Lighthouse VPS. No Docker, no rsync.
#
#   deploy/vps/deploy.sh check    HOST   read-only preflight, changes nothing on the server
#   deploy/vps/deploy.sh deploy   HOST   install or update (idempotent)
#   deploy/vps/deploy.sh rollback HOST   take Refnusa out of nginx, stop its unit, keep data
#   deploy/vps/deploy.sh selftest        local checks only, no SSH
#   deploy/vps/deploy.sh pihps-now  HOST     start the weekly PIHPS job now, wait, print its log
#   deploy/vps/deploy.sh pihps-log  HOST     read-only: journal, timer and last-run.json of the job
#   deploy/vps/deploy.sh pihps-pull HOST DIR copy the raw PIHPS store from the server into DIR
#   deploy/vps/deploy.sh pihps-off  HOST     disable the timer and stop a run (before deploying an older version)
#
# Environment:
#   PIHPS_FIRST_RUN     0 skips the background PIHPS run after a deploy (default 1)
#   REDIRECT_HOSTS      comma-separated names that answer 301 to https://HOST, for example www.HOST
#                       and a previous HOST. A name without its own certificate is added to HOST's
#                       certificate. Pass the same list on every deploy: a name left out stops being served.
#   SSH_TARGET          default ubuntu@43.156.92.70
#   SSH_KEY             default ~/.ssh/playgroundserver_ed25519
#   ALLOW_APT_UPGRADES  default 1; set to 0 to refuse an apt install that would upgrade installed packages
#
# Runs from Git Bash on the operator's machine. Server work happens by piping this same file
# to "sudo -n bash -s -- remote-<phase> HOST ..." over SSH. Those phases refuse to run
# anywhere but on Linux as root. The server is shared by the money-making projects, so every
# step that touches nginx tests first, reloads (never restarts) and checks no other site changed.
set -euo pipefail

SSH_TARGET="${SSH_TARGET:-ubuntu@43.156.92.70}"
SSH_KEY="${SSH_KEY:-${HOME:-}/.ssh/playgroundserver_ed25519}"
ALLOW_APT_UPGRADES="${ALLOW_APT_UPGRADES:-1}"
REDIRECT_HOSTS="${REDIRECT_HOSTS:-}"
PIHPS_FIRST_RUN="${PIHPS_FIRST_RUN:-1}"   # 0 skips the background PIHPS run after a deploy (when the shipped snapshot is fresh)

NODE_VERSION="v24.14.0"
UNITS="refnusa-api.service refnusa-pihps.service refnusa-pihps.timer"
SYNC_HOME="/var/lib/refnusa-sync"
STAGE="/var/tmp/refnusa-stage"
STATE="/var/backups/refnusa"
ACME="/var/www/refnusa/acme"
# IndexNow key: public by design, served as https://HOST/<key>.txt from site/<key>.txt.
INDEXNOW_KEY="b47cb41bdceefa41d1212d515ea837c4"
SITE_AVAIL="/etc/nginx/sites-available/refnusa"
SITE_LINK="/etc/nginx/sites-enabled/zz-refnusa"
API_PORT=8788
LOCK="/var/lock/playgroundserver-deploy.lock"
MIN_MEM_MB=300
MIN_DISK_MB=1024

say()  { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
die()  { printf '\nFAILED: %s\n' "$*" >&2; exit 1; }

usage() {
  cat >&2 <<'EOF'
usage: deploy/vps/deploy.sh check|deploy|rollback|pihps-now|pihps-log|pihps-off HOST
       deploy/vps/deploy.sh pihps-pull HOST DIR
       deploy/vps/deploy.sh selftest
HOST is the public hostname, for example refnusa.43-156-92-70.sslip.io
Extra names that redirect to HOST: REDIRECT_HOSTS=www.example.com,old.example.net deploy/vps/deploy.sh deploy example.com
EOF
  exit 2
}

valid_host() {
  local re='^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
  [[ $1 =~ $re ]]
}

# The redirect list travels to the server as one argument: "-" for none, else comma-separated names.
valid_redirects() { # $1 list, $2 host
  local r
  [[ $1 == - ]] && return 0
  [[ $1 =~ ^[a-z0-9.-]+(,[a-z0-9.-]+)*$ ]] || return 1
  for r in ${1//,/ }; do
    valid_host "$r" && [[ $r != "$2" ]] || return 1
  done
}

redirect_hosts() { # $1 list; prints one name per line, nothing for "-"
  [[ $1 == - ]] || tr ',' '\n' <<<"$1"
}

# ---------------------------------------------------------------------------------------------
# Pure helpers, used on both sides (and by selftest)
# ---------------------------------------------------------------------------------------------

render_site() { # $1 template, $2 host, $3 keep http2 on the 443 listen (1|0), $4 redirect list (default "-")
  local expr="s/__HOST__/$2/g" names="" r cert
  for r in $(redirect_hosts "${4:--}"); do names="$names $r"; done
  expr="$expr;s/ __ALIASES__/$names/"
  if [[ $3 != 1 ]]; then expr="$expr;s/listen 443 ssl http2;/listen 443 ssl;/"; fi
  {
    cat "$1"
    # HTTPS template only: one 443 block per redirect name. A name with its own certificate (a
    # previous HOST) keeps it; any other name is a SAN on HOST's certificate (see r_certify).
    if grep -q '^    listen 443 ' "$1"; then
      for r in $(redirect_hosts "${4:--}"); do
        cert=$2
        if [[ -f /etc/letsencrypt/live/$r/fullchain.pem ]]; then cert=$r; fi
        printf '\nserver {\n    listen 443 ssl http2;\n    server_name %s;\n\n' "$r"
        printf '    ssl_certificate     /etc/letsencrypt/live/%s/fullchain.pem;\n' "$cert"
        printf '    ssl_certificate_key /etc/letsencrypt/live/%s/privkey.pem;\n\n' "$cert"
        printf '    access_log off;\n    error_log  /var/log/nginx/refnusa-error.log;\n\n'
        printf '    return 301 https://%s$request_uri;\n}\n' "$2"
      done
    fi
  } | sed "$expr"
}

# sha256 of every file plus every symlink target, relative paths, stable order.
nginx_manifest() { # $1 directory
  (
    cd "$1"
    find . -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum
    find . -type l -printf 'symlink %p -> %l\n' | LC_ALL=C sort
  )
}

# Changed manifest lines that do not belong to the Refnusa site file or its symlink.
manifest_unexpected() { # $1 before, $2 after
  diff "$1" "$2" | grep '^[<>]' | grep -Ev ' \./sites-(available/refnusa|enabled/zz-refnusa)( |$)' || true
}

# stdin: "nginx -T" output. stdout: the config without the Refnusa site file.
strip_own_conf() {
  awk -v a="$SITE_AVAIL" -v l="$SITE_LINK" '
    /^# configuration file / { f = $4; sub(/:$/, "", f); next }
    f != a && f != l { print }'
}

# stdin: config text. True when every IPv4 443 listen already has http2, or there is none.
listens_all_http2() {
  local lines
  # Comments stripped first: "listen 443 ssl; # http2 later" must not count as http2.
  lines=$(sed 's/#.*$//' | grep -E '^[[:space:]]*listen[[:space:]]+([^;[]*:)?443([[:space:]]|;)' || true)
  [[ -z $lines ]] && return 0
  ! grep -qv http2 <<<"$lines"
}

# stdin: config text. stdout: every server_name token.
server_names() {
  grep -E '^[[:space:]]*server_name[[:space:]]' | sed -E 's/^[[:space:]]*server_name[[:space:]]+//; s/;.*$//' | tr -s ' \t' '\n' || true
}

# ---------------------------------------------------------------------------------------------
# Server side (run as root through "sudo -n bash -s")
# ---------------------------------------------------------------------------------------------

# Three projects (KitAjar, Cellfolk, Refnusa) deploy to this nginx tonight. Every nginx write,
# nginx -t, reload and certbot call happens while holding this lock. Released when the remote
# bash process this phase runs in exits.
take_lock() { exec 9>"$LOCK"; flock -w 300 9 || die "another deploy has held $LOCK for 5 minutes; try again"; say "holding $LOCK"; }

# Which site answers requests for unknown hosts on :80, and which certificate :443 shows
# without SNI. Enabling Refnusa must not change either.
default_probe() {
  local ip
  ip=$(hostname -I | awk '{print $1}')
  printf 'http80 %s\n' "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H 'Host: default-probe.invalid' "http://$ip/" || true)"
  printf 'tls443 %s\n' "$(timeout 10 openssl s_client -connect "$ip:443" -noservername </dev/null 2>/dev/null | openssl x509 -noout -fingerprint -sha256 2>/dev/null || true)"
}

default_same() {
  local before now b80 n80 b443 n443 others443=1
  before=$(cat "$STATE/default-probe.before")
  now=$(default_probe)
  b80=$(sed -n 's/^http80 //p' <<<"$before"); n80=$(sed -n 's/^http80 //p' <<<"$now")
  b443=$(sed -n 's/^tls443 //p' <<<"$before"); n443=$(sed -n 's/^tls443 //p' <<<"$now")
  say "default server probe: before [$b80 | ${b443:-no tls}] now [$n80 | ${n443:-no tls}]"
  # When no other site listens on 443, the certificate shown without SNI is Refnusa's own, and
  # a new primary host is allowed to change it.
  # Here-string, not a pipe into grep -q (SIGPIPE under pipefail, see cmd_selftest).
  grep -qE '^[[:space:]]*listen[[:space:]]+([^;[]*:)?443([[:space:]]|;)' \
    <<<"$(nginx -T 2>/dev/null | strip_own_conf | sed 's/#.*$//')" || others443=0
  if (( ! others443 )); then say "no other site listens on 443: the no-SNI certificate is Refnusa's own"; fi
  [[ $b80 == 000 || $b80 == "$n80" ]] && [[ -z $b443 || $b443 == "$n443" || $others443 == 0 ]]
}

apt_upgrades() { # $@ packages. stdout: installed packages that installing them would upgrade
  apt-get -s -o Debug::NoLocking=1 install --no-install-recommends "$@" 2>/dev/null | awk '/^Inst [^ ]+ \[/ {print $2}' || true
}

r_check() { # $1 allow apt upgrades (0|1)
  local fails=() out conf mem disk listener r tk_code pihps_code
  step "server: $(hostname)"
  say "sudo -n: works (running as $(id -un))"
  say "OS: $(. /etc/os-release && printf '%s' "$PRETTY_NAME"), $(uname -m), kernel $(uname -r)"
  [[ $(uname -m) == x86_64 ]] || fails+=("CPU is $(uname -m); the kit installs the linux-x64 Node build")

  tk_code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 --resolve tiadakesantanpakehadiranmu.com:443:127.0.0.1 https://tiadakesantanpakehadiranmu.com/api/health || true)
  say "TiadaKesan health through nginx: $tk_code"
  [[ $tk_code == 200 ]] || fails+=("TiadaKesan is not healthy before this deploy; nothing was changed")

  if command -v nginx >/dev/null; then
    say "nginx: $(nginx -v 2>&1)"
    systemctl is-active --quiet nginx || fails+=("nginx.service is not active under systemd, so systemctl reload nginx cannot be used")
    if out=$(nginx -t 2>&1); then say "nginx -t: ok"; else say "$out"; fails+=("nginx -t already fails before any change"); fi
    grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/sites-enabled/\*;' /etc/nginx/nginx.conf ||
      fails+=("/etc/nginx/nginx.conf does not include /etc/nginx/sites-enabled/*")
    say "sites-enabled:"
    ls -l /etc/nginx/sites-enabled | sed 's/^/  /'
    conf=$(nginx -T 2>/dev/null | strip_own_conf || true)
    if server_names <<<"$conf" | grep -qxF "$HOST"; then fails+=("$HOST is already a server_name of another nginx site"); fi
    for r in $(redirect_hosts "$REDIRECTS"); do
      if server_names <<<"$conf" | grep -qxF "$r"; then fails+=("$r is already a server_name of another nginx site"); fi
    done
    if listens_all_http2 <<<"$conf"; then
      say "existing 443 listeners use http2: yes, or there are none (Refnusa listens with http2)"
    else
      say "existing 443 listeners use http2: no (Refnusa listens without http2, so the other sites keep their protocol)"
    fi
    say "nginx worker user: $(ps -o user:32= -C nginx | grep -vx root | sort -u | tr '\n' ' ' || true)"
  else
    say "nginx: missing (deploy will run apt-get install --no-install-recommends nginx)"
    out=$(apt_upgrades nginx)
    if [[ -n $out ]]; then
      say "  with the current package lists it would also upgrade: $(tr '\n' ' ' <<<"$out")"
      [[ $1 == 1 ]] || fails+=("installing nginx would upgrade installed packages; read the list, then set ALLOW_APT_UPGRADES=1 or install nginx yourself")
    else
      say "  with the current package lists it upgrades no installed package"
    fi
  fi

  say "memory (MB):"
  free -m | sed 's/^/  /'
  mem=$(awk '/^MemAvailable:/ {print int($2 / 1024)}' /proc/meminfo)
  (( mem >= MIN_MEM_MB )) || fails+=("only ${mem} MB memory available; the kit wants at least ${MIN_MEM_MB} MB so the other services keep their headroom")
  say "disk /:"
  df -h / | sed 's/^/  /'
  disk=$(df -Pm / | awk 'NR == 2 {print $4}')
  (( disk >= MIN_DISK_MB )) || fails+=("only ${disk} MB free on /; the kit wants ${MIN_DISK_MB} MB")
  say "cgroup filesystem: $(stat -fc %T /sys/fs/cgroup)"
  [[ $(stat -fc %T /sys/fs/cgroup) == cgroup2fs ]] || fails+=("cgroup v2 is not mounted, so MemoryMax and CPUQuota would not be enforced")

  listener=$(ss -Hltnp "sport = :$API_PORT" || true)
  if [[ -z $listener ]]; then
    say "port $API_PORT: free"
  elif systemctl is-active --quiet refnusa-api; then
    say "port $API_PORT: used by refnusa-api (ok)"
  else
    say "port $API_PORT: $listener"
    fails+=("port $API_PORT is used by something other than refnusa-api")
  fi

  if [[ -x /opt/refnusa/node/bin/node ]]; then
    say "/opt/refnusa/node: present, $(/opt/refnusa/node/bin/node --version)"
  else
    say "/opt/refnusa/node: missing (deploy downloads Node $NODE_VERSION linux-x64 from nodejs.org)"
  fi

  if command -v certbot >/dev/null; then
    say "certbot: $(certbot --version 2>&1) at $(command -v certbot)"
  else
    say "certbot: missing (deploy will run apt-get install --no-install-recommends certbot)"
    out=$(apt_upgrades certbot)
    if [[ -n $out ]]; then
      say "  with the current package lists it would also upgrade: $(tr '\n' ' ' <<<"$out")"
      [[ $1 == 1 ]] || fails+=("installing certbot would upgrade installed packages; read the list, then set ALLOW_APT_UPGRADES=1 or install certbot yourself")
    else
      say "  with the current package lists it upgrades no installed package"
    fi
  fi
  # authenticator/installer "nginx" means certbot's nginx parser reads every enabled site, ours too.
  say "certbot renewal configs (authenticator, installer):"
  grep -H -E '^(authenticator|installer) ' /etc/letsencrypt/renewal/*.conf 2>/dev/null | sed 's#^/etc/letsencrypt/renewal/#  #' || say "  none"

  say "Refnusa now: site file $([[ -f $SITE_AVAIL ]] && echo present || echo absent)," \
    "enabled $([[ -L $SITE_LINK ]] && echo yes || echo no)," \
    "certificate $([[ -f /etc/letsencrypt/live/$HOST/fullchain.pem ]] && echo present || echo absent)," \
    "api $(systemctl is-active refnusa-api 2>/dev/null || true)"
  say "default server probe: $(default_probe | tr '\n' ' ')"

  # Weekly PIHPS job: information only, never a reason to fail.
  pihps_code=$(curl -s -o /dev/null -w '%{http_code} in %{time_total}s' --max-time 20 https://www.bi.go.id/hargapangan/WebSite/Home/GetCommoditiesTree || true)
  say "PIHPS GetCommoditiesTree from this server: $pihps_code"
  if systemd-analyze calendar 'Sat *-*-* 03:15:00 Asia/Jakarta' >/dev/null 2>&1; then
    say "systemd accepts the timer calendar 'Sat *-*-* 03:15:00 Asia/Jakarta'"
  else
    say "systemd REJECTS the Asia/Jakarta calendar; use 'Fri *-*-* 20:15:00 UTC' in refnusa-pihps.timer"
  fi

  if (( ${#fails[@]} )); then
    step "CHECK FAILED, nothing was changed"
    printf ' - %s\n' "${fails[@]}"
    exit 1
  fi
  step "server check passed, nothing was changed"
}

ensure_nginx() { # $1 allow apt upgrades (0|1)
  local up
  if command -v nginx >/dev/null; then
    systemctl is-active --quiet nginx || die "nginx is installed but not active; start it (sudo systemctl start nginx) and deploy again"
    say "present: $(nginx -v 2>&1), active"
    return 0
  fi
  say "nginx is missing: installing the Ubuntu nginx package with apt-get (no recommends)"
  DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=120 -q update
  up=$(apt_upgrades nginx)
  if [[ -n $up ]]; then
    say "installing nginx also upgrades these installed packages: $(tr '\n' ' ' <<<"$up")"
    [[ $1 == 1 ]] || die "refusing to upgrade installed packages (ALLOW_APT_UPGRADES=0). Read the list, then re-run with ALLOW_APT_UPGRADES=1, or install nginx yourself."
  fi
  DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l NEEDRESTART_SUSPEND=1 \
    apt-get -o DPkg::Lock::Timeout=120 -q -y install --no-install-recommends nginx
  systemctl enable --now nginx
  nginx -t
  say "installed: $(nginx -v 2>&1), active"
}

install_node() {
  local dir=/opt/refnusa/node tmp=/opt/refnusa/.node-download
  local tarball="node-${NODE_VERSION}-linux-x64.tar.xz" base="https://nodejs.org/dist/${NODE_VERSION}"
  if [[ -x $dir/bin/node ]]; then
    # The service user must traverse and execute the tree. Earlier kit versions left the top
    # directory owner-only (700), which made systemd fail with "Permission denied".
    chmod -R u=rwX,go=rX "$dir"
    say "present: $("$dir/bin/node" --version), permissions checked"
    return 0
  fi
  # mv into an existing directory would nest the new tree inside it (node/node/bin/node).
  [[ ! -e $dir ]] || die "$dir exists but has no bin/node; remove it (sudo rm -rf $dir) and deploy again"
  install -d -m 755 -o root -g root /opt/refnusa
  rm -rf "$tmp"
  install -d -m 700 "$tmp" "$tmp/node"
  say "downloading $base/$tarball"
  curl -fsSL --proto '=https' --tlsv1.2 --retry 2 --max-time 600 -o "$tmp/$tarball" "$base/$tarball"
  curl -fsSL --proto '=https' --tlsv1.2 --retry 2 --max-time 60 -o "$tmp/SHASUMS256.txt" "$base/SHASUMS256.txt"
  (cd "$tmp" && grep -E "^[0-9a-f]{64}  ${tarball//./\\.}\$" SHASUMS256.txt | sha256sum -c -) ||
    die "checksum of $tarball does not match SHASUMS256.txt"
  tar -xJf "$tmp/$tarball" -C "$tmp/node" --strip-components=1 --no-same-owner
  "$tmp/node/bin/node" --disable-warning=ExperimentalWarning -e \
    'require("node:sqlite"); if (!process.version.startsWith("v24.")) process.exit(1)' ||
    die "the downloaded Node does not run or lacks node:sqlite"
  chown -R root:root "$tmp/node"
  # "$tmp/node" was created 700 above; go-w alone left it unreadable to the service user.
  chmod -R u=rwX,go=rX "$tmp/node"
  mv "$tmp/node" "$dir"
  rm -rf "$tmp"
  say "installed: $("$dir/bin/node" --version) (system Node, if any, untouched)"
}

ensure_user_dirs() {
  getent group refnusa >/dev/null || groupadd --system refnusa
  getent passwd refnusa >/dev/null ||
    useradd --system --gid refnusa --home-dir /opt/refnusa --no-create-home --shell /usr/sbin/nologin refnusa
  # The weekly PIHPS job runs as its own user: it owns only its state directory and writes nothing else.
  getent group refnusa-sync >/dev/null || groupadd --system refnusa-sync
  getent passwd refnusa-sync >/dev/null ||
    useradd --system --gid refnusa-sync --home-dir "$SYNC_HOME" --no-create-home --shell /usr/sbin/nologin refnusa-sync
  install -d -m 755 -o root -g root /opt/refnusa /var/www/refnusa "$ACME"
  install -d -m 700 -o root -g root /etc/refnusa
  install -d -m 750 -o refnusa-sync -g refnusa-sync "$SYNC_HOME"
  say "users refnusa, refnusa-sync; /opt/refnusa, /var/www/refnusa, $ACME 755 root:root; /etc/refnusa 700 root:root; $SYNC_HOME 750 refnusa-sync"
}

# Replace a live directory with a staged copy when the content differs. Sets SYNC_CHANGED.
sync_dir() { # $1 staged dir, $2 live dir
  SYNC_CHANGED=0
  chmod -R u=rwX,go=rX "$1"
  if [[ -d $2 ]] && diff -rq "$1" "$2" >/dev/null; then
    say "unchanged: $2"
    return 0
  fi
  rm -rf "$2.new" "$2.old"
  cp -a "$1" "$2.new"
  chown -R root:root "$2.new"
  if [[ -d $2 ]]; then mv "$2" "$2.old"; fi
  mv "$2.new" "$2"
  rm -rf "$2.old"
  SYNC_CHANGED=1
  say "updated: $2"
}

write_env() { # sets ENV_CHANGED
  local env=/etc/refnusa/env
  ENV_CHANGED=0
  if [[ -e $env ]]; then
    chown root:root "$env"
    chmod 600 "$env"
    say "$env exists, left as is (mode 600)"
    if ! grep -qx "PUBLIC_ORIGIN=https://$HOST" "$env"; then
      # A domain switch: the API builds absolute links (the /openapi.json server) from it.
      sed -i '/^PUBLIC_ORIGIN=/d' "$env"
      echo "PUBLIC_ORIGIN=https://$HOST" >>"$env"
      ENV_CHANGED=1
      say "PUBLIC_ORIGIN in $env set to https://$HOST"
    fi
    return 0
  fi
  install -m 600 -o root -g root /dev/null "$env"
  cat >"$env" <<EOF
PORT=8788
BIND=127.0.0.1
DB_PATH=/opt/refnusa/app/build/refnusa.db
PUBLIC_ORIGIN=https://$HOST
EOF
  ENV_CHANGED=1
  say "$env written, mode 600"
}

install_units() { # sets UNITS_CHANGED
  local u
  UNITS_CHANGED=0
  for u in $UNITS; do
    if cmp -s "$STAGE/deploy/vps/systemd/$u" "/etc/systemd/system/$u"; then
      say "unchanged: $u"
      continue
    fi
    install -m 644 -o root -g root "$STAGE/deploy/vps/systemd/$u" "/etc/systemd/system/$u"
    say "installed: /etc/systemd/system/$u"
    UNITS_CHANGED=1
  done
  if (( UNITS_CHANGED )); then
    systemctl daemon-reload
    systemd-analyze verify /etc/systemd/system/refnusa-api.service /etc/systemd/system/refnusa-pihps.service /etc/systemd/system/refnusa-pihps.timer
  fi
}

wait_health() {
  local body re='"status"[[:space:]]*:[[:space:]]*"ok"'
  for _ in $(seq 1 30); do
    body=$(curl -fs --max-time 2 http://127.0.0.1:8788/health || true)
    if [[ $body =~ $re ]]; then
      say "GET http://127.0.0.1:8788/health -> $body"
      return 0
    fi
    sleep 1
  done
  journalctl -u refnusa-api -n 40 --no-pager || true
  die "refnusa-api did not answer /health within 30 seconds"
}

# Install the rendered template as the Refnusa site. nginx -t before any reload; on failure
# the previous file comes back and nginx is not reloaded. After the reload, the default server
# must be unchanged, otherwise Refnusa is taken out of nginx again.
install_site() { # $1 template path
  local keep_h2=1 new="$STATE/site.rendered" prev="$STATE/site.previous" had_file=0 had_link=0
  nginx -T 2>/dev/null | strip_own_conf | listens_all_http2 || keep_h2=0
  render_site "$1" "$HOST" "$keep_h2" "$REDIRECTS" >"$new"
  if (( ! keep_h2 )); then say "existing 443 listeners do not use http2: Refnusa listens without it"; fi
  if cmp -s "$new" "$SITE_AVAIL" && [[ "$(readlink "$SITE_LINK" || true)" == "$SITE_AVAIL" ]]; then
    say "nginx site unchanged ($(basename "$1")), no reload"
    return 0
  fi
  if [[ -f $SITE_AVAIL ]]; then cp -p "$SITE_AVAIL" "$prev"; had_file=1; fi
  if [[ -L $SITE_LINK ]]; then had_link=1; fi
  install -m 644 -o root -g root "$new" "$SITE_AVAIL"
  ln -sfn "$SITE_AVAIL" "$SITE_LINK"
  if ! nginx -t; then
    say "nginx -t failed: restoring the previous Refnusa site state. nginx was NOT reloaded."
    if (( had_file )); then install -m 644 -o root -g root "$prev" "$SITE_AVAIL"; else rm -f "$SITE_AVAIL"; fi
    if (( ! had_link )); then rm -f "$SITE_LINK"; fi
    nginx -t || say "WARNING: nginx -t still fails with Refnusa restored; the error is elsewhere in /etc/nginx"
    die "nginx configuration test failed for $(basename "$1")"
  fi
  systemctl reload nginx
  sleep 2
  systemctl is-active --quiet nginx || die "nginx is not active after reload"
  if ! default_same; then
    say "The site answering unknown hosts changed. Taking Refnusa out of nginx again."
    rm -f "$SITE_LINK"
    nginx -t && systemctl reload nginx
    die "enabling Refnusa changed the default nginx server; it has been disabled again"
  fi
  say "nginx reloaded with $(basename "$1")"
}

r_install() { # $1 allow apt upgrades (0|1)
  take_lock
  # A running weekly job must not swap files under this deploy. The swap waits for this lock too.
  if systemctl cat refnusa-pihps.service >/dev/null 2>&1; then
    systemctl stop refnusa-pihps.service
    say "weekly PIHPS job stopped if it was running"
  fi

  step "upload"
  [[ -f $STAGE/server/server.mjs && -f $STAGE/package.json && -f $STAGE/build/refnusa.db && -d $STAGE/build/site &&
    -d $STAGE/scripts && -d $STAGE/data && -d $STAGE/site && -f $STAGE/deploy/vps/pihps-swap.sh ]] ||
    die "the upload in $STAGE is incomplete"
  say "upload in $STAGE is complete"

  step "nginx"
  ensure_nginx "$1"

  step "snapshot of /etc/nginx before any change"
  install -d -m 700 -o root -g root "$STATE"
  nginx_manifest /etc/nginx >"$STATE/nginx-manifest.before"
  tar -czf "$STATE/etc-nginx-before-deploy.tgz" -C / etc/nginx
  default_probe >"$STATE/default-probe.before"
  say "$(wc -l <"$STATE/nginx-manifest.before") entries in $STATE/nginx-manifest.before; copy in $STATE/etc-nginx-before-deploy.tgz"

  step "standalone Node $NODE_VERSION in /opt/refnusa/node"
  install_node

  step "system user and directories"
  ensure_user_dirs
  for u in refnusa refnusa-sync; do
    runuser -u "$u" -- test -x /opt/refnusa/node/bin/node ||
      die "the $u user cannot execute /opt/refnusa/node/bin/node; check the permissions of /opt/refnusa/node"
  done
  say "the refnusa and refnusa-sync users can execute /opt/refnusa/node/bin/node"

  step "app and site"
  install -d -m 700 "$STAGE/app" "$STAGE/app/build"
  # The whole source tree travels so the weekly job can rebuild on the server; server/handlers/calc.mjs imports ../../site/calc.js.
  mv "$STAGE/server" "$STAGE/package.json" "$STAGE/scripts" "$STAGE/data" "$STAGE/site" "$STAGE/app/"
  mv "$STAGE/build/refnusa.db" "$STAGE/app/build/"
  install -d -m 700 "$STAGE/app/deploy" "$STAGE/app/deploy/vps"
  mv "$STAGE/deploy/vps/pihps-swap.sh" "$STAGE/app/deploy/vps/"
  # BUILD_ID: a hash of what is installed. The weekly job records it and the swap refuses to run if it changed.
  (cd "$STAGE/app" && find . -type f ! -name BUILD_ID -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -c1-16) >"$STAGE/app/BUILD_ID"
  say "BUILD_ID $(cat "$STAGE/app/BUILD_ID")"
  sync_dir "$STAGE/app" /opt/refnusa/app
  local app_changed=$SYNC_CHANGED
  sync_dir "$STAGE/build/site" /var/www/refnusa/site

  step "environment file"
  write_env

  step "API service"
  install_units
  systemctl enable refnusa-api.service
  systemctl enable --now refnusa-pihps.timer
  if (( UNITS_CHANGED )); then systemctl restart refnusa-pihps.timer; fi
  say "refnusa-pihps.timer enabled: $(systemctl list-timers refnusa-pihps.timer --no-legend | head -1)"
  if (( app_changed || ENV_CHANGED || UNITS_CHANGED )) || ! systemctl is-active --quiet refnusa-api; then
    systemctl reset-failed refnusa-api 2>/dev/null || true
    systemctl restart refnusa-api
    say "refnusa-api (re)started"
  else
    say "refnusa-api unchanged and running, not restarted"
  fi
  wait_health

  step "nginx site"
  if [[ -f /etc/letsencrypt/live/$HOST/fullchain.pem ]]; then
    install_site "$STAGE/deploy/vps/nginx/refnusa-https.conf"
  else
    install_site "$STAGE/deploy/vps/nginx/refnusa-http.conf"
  fi
}

r_acme_probe() { # $1 token
  install -d -m 755 "$ACME/.well-known" "$ACME/.well-known/acme-challenge"
  printf '%s' "$1" >"$ACME/.well-known/acme-challenge/refnusa-probe-$1"
  chmod 644 "$ACME/.well-known/acme-challenge/refnusa-probe-$1"
}

ensure_certbot() { # $1 allow apt upgrades (0|1)
  local up
  if command -v certbot >/dev/null; then return 0; fi
  say "certbot is missing: installing the Ubuntu certbot package with apt-get (no recommends, needrestart suspended so no running service restarts)"
  DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=120 -q update
  up=$(apt_upgrades certbot)
  if [[ -n $up ]]; then
    say "installing certbot would also upgrade these installed packages: $(tr '\n' ' ' <<<"$up")"
    [[ $1 == 1 ]] || die "refusing to upgrade installed packages (ALLOW_APT_UPGRADES=0). Read the list, then re-run with ALLOW_APT_UPGRADES=1, or install certbot yourself."
  fi
  DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l NEEDRESTART_SUSPEND=1 \
    apt-get -o DPkg::Lock::Timeout=120 -q -y install --no-install-recommends certbot
}

r_certify() { # $1 token, $2 probe ok (0|1), $3 allow apt upgrades (0|1)
  take_lock
  local live="/etc/letsencrypt/live/$HOST/fullchain.pem" r names=("$HOST") missing=0
  rm -f "$ACME/.well-known/acme-challenge/refnusa-probe-$1"
  for r in $(redirect_hosts "$REDIRECTS"); do
    [[ -f /etc/letsencrypt/live/$r/fullchain.pem ]] || names+=("$r")
  done
  step "certificate for ${names[*]}"
  if [[ -f $live ]]; then
    for r in "${names[@]}"; do
      grep -qxF "DNS:$r" <<<"$(openssl x509 -in "$live" -noout -ext subjectAltName | tr ',' '\n' | sed 's/^[[:space:]]*//')" || missing=1
    done
    if (( ! missing )); then
      say "already present and covers every name, certbot not run"
      if [[ $2 != 1 ]]; then say "WARNING: the ACME path is not reachable from outside; renewal will fail until it is"; fi
      return 0
    fi
    say "present but does not cover every name: certbot expands it"
  fi
  [[ $2 == 1 ]] || die "http://$HOST/.well-known/acme-challenge/ did not serve the probe to the operator's machine. Check that $HOST resolves to this VPS and that port 80 is open in the Lighthouse firewall. Let's Encrypt was not contacted."
  ensure_certbot "$3"
  certbot certonly --webroot -w "$ACME" $(printf -- '-d %s ' "${names[@]}") --cert-name "$HOST" --expand \
    --non-interactive --agree-tos --register-unsafely-without-email \
    --deploy-hook "systemctl reload nginx"
  [[ -f $live ]] || die "certbot finished but $live is missing"
}

r_finish() {
  take_lock
  local extra r got
  [[ -f /etc/letsencrypt/live/$HOST/fullchain.pem ]] || die "no certificate for $HOST"
  step "nginx: HTTPS site"
  install_site "$STAGE/deploy/vps/nginx/refnusa-https.conf"

  step "/etc/nginx compared with the snapshot taken before this deploy"
  nginx_manifest /etc/nginx >"$STATE/nginx-manifest.after"
  extra=$(manifest_unexpected "$STATE/nginx-manifest.before" "$STATE/nginx-manifest.after")
  if [[ -n $extra ]]; then
    printf '%s\n' "$extra"
    die "files in /etc/nginx OTHER than the Refnusa site changed during this deploy (listed above). Copy from before the deploy: $STATE/etc-nginx-before-deploy.tgz"
  fi
  diff "$STATE/nginx-manifest.before" "$STATE/nginx-manifest.after" | grep '^[<>]' | sed 's/^/  /' || true
  say "nothing in /etc/nginx changed except the Refnusa site file and its symlink"

  step "server-side request through nginx"
  curl -fsS --max-time 10 --resolve "$HOST:443:127.0.0.1" "https://$HOST/health"
  echo
  for r in $(redirect_hosts "$REDIRECTS"); do
    got=$(curl -sS -o /dev/null --max-time 10 -w '%{http_code} %{redirect_url}' --resolve "$r:443:127.0.0.1" "https://$r/v1/datasets?x=y" || true)
    say "https://$r/v1/datasets?x=y -> $got"
    [[ $got == "301 https://$HOST/v1/datasets?x=y" ]] || die "https://$r does not redirect to https://$HOST (the site for $HOST is already live)"
  done
  rm -rf "$STAGE"
}

r_rollback() {
  take_lock
  step "nginx"
  if [[ -L $SITE_LINK ]]; then
    rm -f "$SITE_LINK"
    if nginx -t; then
      systemctl reload nginx
      say "Refnusa removed from nginx, nginx reloaded"
    else
      ln -s "$SITE_AVAIL" "$SITE_LINK"
      die "nginx -t fails even without Refnusa; symlink restored, nginx NOT reloaded"
    fi
  else
    say "Refnusa is not enabled in nginx"
  fi
  step "systemd"
  if systemctl cat refnusa-pihps.timer >/dev/null 2>&1; then
    systemctl disable --now refnusa-pihps.timer
    systemctl stop refnusa-pihps.service
    say "stopped and disabled the weekly PIHPS timer"
  fi
  if systemctl cat refnusa-api.service >/dev/null 2>&1; then
    systemctl disable --now refnusa-api.service
    say "stopped and disabled refnusa-api.service"
  fi
  step "kept on purpose"
  say "certificate: /etc/letsencrypt/live/$HOST (remove with: sudo certbot delete --cert-name $HOST)"
  say "files: $SITE_AVAIL, /opt/refnusa, /var/www/refnusa, /etc/refnusa/env, unit file"
  say "deploy.sh deploy $HOST brings it back"
}

r_pihps_start() { # after a deploy: one run in the background
  systemctl start --no-block refnusa-pihps.service
  say "weekly PIHPS job started in the background: deploy.sh pihps-log $HOST shows it"
}

r_pihps_now() {
  local rc=0
  systemctl start refnusa-pihps.service || rc=$?
  journalctl -u refnusa-pihps -n 80 --no-pager || true
  (( rc == 0 )) || die "the weekly PIHPS job failed (exit $rc); the live data was not changed unless the log says installed"
}

r_pihps_log() {
  systemctl list-timers refnusa-pihps.timer --no-pager || true
  systemctl status refnusa-pihps.service --no-pager -n 0 || true
  cat "$SYNC_HOME/last-run.json" 2>/dev/null || say "no last-run.json yet"
  journalctl -u refnusa-pihps -n 200 --no-pager || true
}

r_pihps_off() {
  take_lock
  systemctl disable --now refnusa-pihps.timer
  systemctl stop refnusa-pihps.service
  say "weekly PIHPS timer disabled and no run active; the next deploy enables it again"
}

# ---------------------------------------------------------------------------------------------
# Operator side (Git Bash)
# ---------------------------------------------------------------------------------------------

remote() { # $1 phase, then arguments; every argument is validated and has no spaces
  ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "sudo -n bash -s -- $*" <"$SELF" || die "server phase $1 failed (see the output above)"
}

http_code() {
  curl -s -o /dev/null -w '%{http_code}' --max-time 20 --ssl-revoke-best-effort "$1" || true
}

ssh_ready() {
  step "local: SSH to $SSH_TARGET"
  [[ -f $SSH_KEY ]] || die "SSH key $SSH_KEY not found. Set SSH_KEY, or create the key as described in deploy/vps/README.md."
  ssh -n "${SSH_OPTS[@]}" "$SSH_TARGET" 'set -euo pipefail; true' ||
    die "SSH login to $SSH_TARGET with $SSH_KEY failed. Add the public key from OrcaTerm first (README step 1)."
  ssh -n "${SSH_OPTS[@]}" "$SSH_TARGET" 'set -euo pipefail; sudo -n true' ||
    die "sudo on the server needs a password. This kit never types or asks for one. Use a user with passwordless sudo (the default ubuntu user on Lighthouse has it)."
  say "ssh ok, sudo -n ok"
}

cmd_check() {
  ssh_ready
  remote remote-check "$HOST" "$REDIRECTS" "$ALLOW_APT_UPGRADES"
  step "check passed"
}

upload() {
  step "upload app, site and kit to $STAGE"
  tar -cf - -C "$REPO" --exclude=node_modules --exclude=.DS_Store \
    server build/refnusa.db build/site package.json scripts data site deploy/vps/nginx deploy/vps/systemd deploy/vps/pihps-swap.sh |
    ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "sudo -n bash -c 'set -euo pipefail; umask 077; rm -rf $STAGE; mkdir $STAGE; tar -xf - -C $STAGE --no-same-owner --no-same-permissions; du -sh $STAGE'" ||
    die "upload failed"
}

verify_301() { # $1 url, $2 expected location
  local got
  got=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 20 --ssl-revoke-best-effort "$1" || true)
  say "$1 -> $got"
  [[ $got == "301 $2" ]] || die "$1 should answer 301 to $2"
}

verify_200() { # $1 url, $2 label
  local code
  code=$(http_code "$1")
  say "$1 -> $code ($2)"
  [[ $code == 200 ]] || die "$1 answered $code. To take Refnusa offline: deploy/vps/deploy.sh rollback $HOST"
}

# IndexNow (the KettleHour pattern): tell Bing and its partners which URLs the sitemap lists. Wait
# until the key file is served first: Bing caches a failed key fetch and answers 403 for that key.
indexnow_ping() {
  local key_url="https://$HOST/$INDEXNOW_KEY.txt" dir="$REPO/build/site" urls i
  for i in $(seq 1 24); do
    [[ $(curl -s --max-time 10 "$key_url" || true) == "$INDEXNOW_KEY" ]] && break
    sleep 5
  done
  if [[ $(curl -s --max-time 10 "$key_url" || true) != "$INDEXNOW_KEY" ]]; then
    say "indexnow: $key_url is not live yet, ping skipped"
    return 0
  fi
  # every sitemap-*.xml, at most 10000 URLs per request (the IndexNow limit)
  local list part code n=0 bodyf
  list=$(mktemp); bodyf=$(mktemp)
  grep -ho '<loc>[^<]*</loc>' "$dir"/sitemap-*.xml | sed -e 's#</*loc>##g' -e 's/.*/"&"/' > "$list"
  split -l 10000 "$list" "$list.part."
  for part in "$list".part.*; do
    urls=$(paste -sd, "$part")
    printf '%s' "{\"host\":\"$HOST\",\"key\":\"$INDEXNOW_KEY\",\"keyLocation\":\"$key_url\",\"urlList\":[$urls]}" > "$bodyf"
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 -X POST https://api.indexnow.org/indexnow \
      -H 'Content-Type: application/json; charset=utf-8' --data-binary @"$bodyf" || true)
    n=$((n + 1)); say "indexnow: batch $n, HTTP $code, $(wc -l < "$part") URLs"
  done
  rm -f "$list" "$bodyf" "$list".part.*
}

# A deploy ships the repo's data/food-* files. Refuse when the server already holds a newer PIHPS snapshot (the weekly
# job writes it there, not into git): pihps-pull it, rebuild the data files, commit, then deploy. FORCE_OLDER_FOOD=1 overrides.
food_guard() {
  local live repo
  live=$(ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "sudo -n grep observed_on_max /opt/refnusa/app/data/food-prices.meta.json" </dev/null 2>/dev/null | grep -o '[0-9]\{4\}-[0-9][0-9]-[0-9][0-9]' | head -1 || true)
  repo=$(grep observed_on_max "$REPO/data/food-prices.meta.json" | grep -o '[0-9]\{4\}-[0-9][0-9]-[0-9][0-9]' | head -1)
  say "food prices: server $live, repo $repo"
  [[ ! $live =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ || ! $live > $repo || ${FORCE_OLDER_FOOD:-0} == 1 ]] ||
    die "the server holds food prices from $live, newer than the repo's $repo; deploying would roll them back. Run deploy.sh pihps-pull $HOST DIR, rebuild data/food-* with scripts/fetch-pihps.mjs --no-fetch, commit, deploy again (FORCE_OLDER_FOOD=1 overrides)"
}

cmd_deploy() {
  local token got probe_ok=0 r code mcp_code
  if [[ -d $REPO/.git ]] && [[ -n $(git -C "$REPO" status --porcelain) ]]; then
    die "the working tree has uncommitted or untracked files; deploy from a clean tree or a git archive export"
  fi
  step "local: TiadaKesan healthy before touching anything"
  verify_200 "https://tiadakesantanpakehadiranmu.com/" "TiadaKesan home, before"
  verify_200 "https://tiadakesantanpakehadiranmu.com/api/health" "TiadaKesan API, before"

  cmd_selftest
  [[ -f $REPO/server/server.mjs ]] || die "server/server.mjs is missing in $REPO; nothing was sent"
  cmd_check
  food_guard
  (cd "$REPO" && npm run build)
  (cd "$REPO" && npm run site -- "https://$HOST")
  upload
  remote remote-install "$HOST" "$REDIRECTS" "$ALLOW_APT_UPGRADES"

  step "local: ACME path reachable from the internet"
  token=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
  remote remote-acme-probe "$HOST" "$REDIRECTS" "$token"
  got=$(curl -s --max-time 15 "http://$HOST/.well-known/acme-challenge/refnusa-probe-$token" || true)
  if [[ $got == "$token" ]]; then
    probe_ok=1
    say "http://$HOST/.well-known/acme-challenge/ serves the probe"
  else
    say "probe not served (got: ${got:0:80})"
  fi
  remote remote-certify "$HOST" "$REDIRECTS" "$token" "$probe_ok" "$ALLOW_APT_UPGRADES"
  remote remote-finish "$HOST" "$REDIRECTS"

  step "local: final verification from the internet"
  verify_200 "https://$HOST/" "Refnusa home"
  verify_200 "https://$HOST/health" "Refnusa API"
  verify_200 "https://$HOST/v1/datasets" "Refnusa datasets"
  mcp_code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 -X POST -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":1,"method":"ping"}' "https://$HOST/mcp")
  say "https://$HOST/mcp (MCP ping) -> $mcp_code"
  [[ $mcp_code == 200 ]] || die "https://$HOST/mcp did not answer 200 to an MCP ping"
  got=$(curl -s --max-time 10 "https://$HOST/openapi.json" || true)
  [[ $got == *"\"url\":\"https://$HOST\""* ]] || die "https://$HOST/openapi.json does not name https://$HOST as its server; check PUBLIC_ORIGIN in /etc/refnusa/env"
  say "https://$HOST/openapi.json names https://$HOST"
  for r in $(redirect_hosts "$REDIRECTS"); do
    verify_301 "https://$r/v1/datasets?x=y" "https://$HOST/v1/datasets?x=y"
    verify_301 "http://$r/" "https://$HOST/"
  done

  step "local: TiadaKesan still healthy after the Refnusa deploy"
  for u in "https://tiadakesantanpakehadiranmu.com/" "https://tiadakesantanpakehadiranmu.com/api/health"; do
    code=$(http_code "$u")
    say "$u -> $code (TiadaKesan, after)"
    if [[ $code != 200 ]]; then
      remote remote-rollback "$HOST" "$REDIRECTS"
      die "TiadaKesan answered $code after the Refnusa deploy; Refnusa was taken out of nginx"
    fi
  done

  step "local: IndexNow"
  indexnow_ping
  if [[ $PIHPS_FIRST_RUN == 0 ]]; then
    step "local: weekly PIHPS job, first run skipped (PIHPS_FIRST_RUN=0)"
  else
  step "local: weekly PIHPS job, first run in the background"
  (remote remote-pihps-start "$HOST" "$REDIRECTS") || say "the first PIHPS run could not be started; the timer still runs on Saturday (deploy.sh pihps-now $HOST)"
  fi
  step "deploy finished: https://$HOST/"
}

cmd_rollback() {
  ssh_ready
  remote remote-rollback "$HOST" "$REDIRECTS"
}

cmd_pihps_now() { ssh_ready; remote remote-pihps-now "$HOST" "$REDIRECTS"; }
cmd_pihps_log() { ssh_ready; remote remote-pihps-log "$HOST" "$REDIRECTS"; }
cmd_pihps_off() { ssh_ready; remote remote-pihps-off "$HOST" "$REDIRECTS"; }

# Copies the raw PIHPS store (/var/lib/refnusa-sync/pihps-latest and pihps-history) into DIR, so a later commit can carry the
# exact figures the live site used. Read-only on the server.
cmd_pihps_pull() {
  [[ -n ${DIR:-} ]] || usage
  ssh_ready
  mkdir -p "$DIR"
  ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "sudo -n tar -cf - --exclude='*.part' -C $SYNC_HOME pihps-latest pihps-history" | tar -xf - -C "$DIR" ||
    die "could not copy the raw store"
  say "copied to $DIR"
}

cmd_selftest() {
  local https="$REPO/deploy/vps/nginx/refnusa-https.conf" http="$REPO/deploy/vps/nginx/refnusa-http.conf"
  local bad=0 t n fmt out loc frag
  step "selftest (local, no SSH)"

  # The widget-pages location is the one deliberate exception: it repeats the full header set itself.
  if awk '/location ~ \^\/widget\//{w=1} w && /^    }/{w=0; next} !w && /^[ \t]{8,}add_header/{print NR": "$0; f=1} END{exit !f}' "$https"; then say "add_header inside a location (other than the widget pages) would drop the site headers there"; bad=1; fi

  for t in "$http" "$https"; do
    if grep -qE '^[[:space:]]*listen[^;]*default_server' "$t"; then say "default_server found in $t"; bad=1; fi
  done
  if [[ zz-refnusa > tiadakesan ]]; then
    say "ok zz-refnusa sorts after tiadakesan in sites-enabled"
  else
    say "zz-refnusa does not sort after tiadakesan"
    bad=1
  fi

  # Here-strings, not pipes: under pipefail "render_site | grep -q" fails with SIGPIPE as soon as
  # grep -q stops reading, whatever it matched.
  for t in "$REPO"/deploy/vps/nginx/*.conf; do
    if grep -q '__' <<<"$(render_site "$t" example.test 1)"; then say "placeholder left in $t"; bad=1; fi
    # Guest addresses ride in ?x= and in same-origin Referer headers: one query-free log line per server.
    n=$(grep -c '^server {' "$t" || true)
    if [[ $(grep -c '^[[:space:]]*access_log' "$t") -ne $n ||
      $(grep -cE '^[[:space:]]*access_log (/var/log/nginx/refnusa-access\.log refnusa|off);$' "$t") -ne $n ]]; then
      say "every server block in $t needs 'access_log ... refnusa;' or 'access_log off;'"
      bad=1
    fi
    if grep -q 'proxy_pass' "$t"; then
      grep -qF 'proxy_pass http://127.0.0.1:8788;' "$t" || { say "$t proxies somewhere other than 127.0.0.1:8788"; bad=1; }
    else
      grep -qF 'location ^~ /.well-known/acme-challenge/' "$t" || { say "$t has no proxy_pass and no ACME challenge location"; bad=1; }
    fi
  done
  fmt=$(grep -E '^log_format refnusa ' "$https" || true)
  if [[ -z $fmt ]] || grep -qE '\$(request|request_uri|args|query_string|http_referer)([^a-z_]|$)|\$arg_' <<<"$fmt"; then
    say "log_format refnusa is missing, or logs the query string or the referer"
    bad=1
  fi

  loc=$(grep -E '^[[:space:]]*location ~ \^/\(' "$https" || true)
  if [[ -z $loc ]]; then
    say "no API location regex found in $https"
    bad=1
  else
    for frag in 'v1/' 'mcp' 'health' 'openapi\.json' 'changelog\.json'; do
      grep -qF "$frag" <<<"$loc" || { say "API location regex missing $frag"; bad=1; }
    done
    say "API location regex covers: $loc"
  fi

  out=$(render_site "$https" example.test 0)
  if ! grep -q '^    listen 443 ssl;$' <<<"$out"; then say "http2 strip does not apply"; bad=1; fi

  out=$(render_site "$https" example.test 1 www.example.test,old.example.test)
  n=$(grep -c '^server {' <<<"$out" || true)
  if grep -q '__' <<<"$out" ||
    [[ $(grep -cE '^[[:space:]]*access_log (/var/log/nginx/refnusa-access\.log refnusa|off);$' <<<"$out") -ne $n ]] ||
    [[ $(grep -cF 'return 301 https://example.test$request_uri;' <<<"$out") -ne 3 ]] ||
    ! grep -qx '    server_name example.test www.example.test old.example.test;' <<<"$out" ||
    ! grep -qx '    server_name old.example.test;' <<<"$out"; then
    say "rendering with REDIRECT_HOSTS is wrong"
    bad=1
  else
    say "ok redirect blocks for www.example.test,old.example.test"
  fi
  if valid_redirects - example.test && valid_redirects www.example.test,old.example.test example.test &&
    ! valid_redirects example.test example.test && ! valid_redirects ,x.test example.test && ! valid_redirects '' example.test; then
    say "ok redirect list validation"
  else
    say "valid_redirects accepts or refuses the wrong lists"
    bad=1
  fi

  if [[ $INDEXNOW_KEY =~ ^[0-9a-f]{32}$ && -f $REPO/site/$INDEXNOW_KEY.txt && $(<"$REPO/site/$INDEXNOW_KEY.txt") == "$INDEXNOW_KEY" ]]; then
    say "ok site/$INDEXNOW_KEY.txt holds the IndexNow key"
  else
    say "the IndexNow key file site/<INDEXNOW_KEY>.txt is missing or does not hold exactly the key"
    bad=1
  fi

  # Weekly PIHPS job: the swap is the only root step and must stay out of nginx, other projects and apt.
  local swap="$REPO/deploy/vps/pihps-swap.sh" svc="$REPO/deploy/vps/systemd/refnusa-pihps.service" tmr="$REPO/deploy/vps/systemd/refnusa-pihps.timer"
  if grep -vE '^[[:space:]]*#' "$swap" | grep -qiE 'nginx|tiadakesan|kitajar|cellfolk|apt-get|apt |certbot'; then
    say "pihps-swap.sh mentions nginx, another project, apt or certbot"; bad=1
  fi
  if ! grep -qF "LOCK=\"\${SWAP_LOCK:-$LOCK}\"" "$swap" || ! grep -q 'flock -w 300 9' "$swap"; then
    say "pihps-swap.sh does not take the shared deploy lock $LOCK"; bad=1
  fi
  bash -n "$swap" || { say "pihps-swap.sh has a syntax error"; bad=1; }
  for frag in 'User=refnusa-sync' 'ReadWritePaths=/var/lib/refnusa-sync' 'MemoryMax=900M' 'MemorySwapMax=0' 'CPUQuota=50%' 'ProtectSystem=strict' \
    'SyslogIdentifier=refnusa-pihps' 'TimeoutStartSec=45min' 'ExecStartPost=+/bin/bash /opt/refnusa/app/deploy/vps/pihps-swap.sh'; do
    grep -qxF "$frag" "$svc" || { say "refnusa-pihps.service lacks $frag"; bad=1; }
  done
  if grep -q '^SystemCallFilter' "$svc"; then say "refnusa-pihps.service must not set SystemCallFilter"; bad=1; fi
  for frag in 'OnCalendar=Sat *-*-* 03:15:00 Asia/Jakarta' 'Persistent=true' 'RandomizedDelaySec=20min'; do
    grep -qxF "$frag" "$tmr" || { say "refnusa-pihps.timer lacks $frag"; bad=1; }
  done
  if ! grep -qF "INDEXNOW_KEY = '$INDEXNOW_KEY'" "$REPO/scripts/weekly-pihps.mjs"; then
    say "scripts/weekly-pihps.mjs does not hold the same IndexNow key as this kit"; bad=1
  fi

  (( bad == 0 )) || die "selftest failed"
  say "selftest passed"
}

main() {
  local cmd="${1:-}"
  case $cmd in
    remote-*)
      [[ $(uname -s) == Linux && $EUID -eq 0 ]] || die "$cmd runs only on the server, as root, through deploy.sh"
      exec </dev/null
      export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin LC_ALL=C
      umask 022
      HOST="${2:-}"
      valid_host "$HOST" || die "invalid host"
      REDIRECTS="${3:-}"
      valid_redirects "$REDIRECTS" "$HOST" || die "invalid redirect list"
      case $cmd in
        remote-check) r_check "${4:-0}" ;;
        remote-install) r_install "${4:-0}" ;;
        remote-acme-probe) [[ ${4:-} =~ ^[0-9a-f]{32}$ ]] || die "bad token"; r_acme_probe "$4" ;;
        remote-certify) [[ ${4:-} =~ ^[0-9a-f]{32}$ ]] || die "bad token"; r_certify "$4" "${5:-0}" "${6:-0}" ;;
        remote-finish) r_finish ;;
        remote-rollback) r_rollback ;;
        remote-pihps-start) r_pihps_start ;;
        remote-pihps-now) r_pihps_now ;;
        remote-pihps-log) r_pihps_log ;;
        remote-pihps-off) r_pihps_off ;;
        *) die "unknown phase $cmd" ;;
      esac
      ;;
    check | deploy | rollback | selftest | pihps-now | pihps-log | pihps-off | pihps-pull)
      SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
      REPO="$(cd "$(dirname "$SELF")/../.." && pwd)"
      if [[ $ALLOW_APT_UPGRADES != 1 ]]; then ALLOW_APT_UPGRADES=0; fi
      if [[ $cmd != selftest ]]; then
        HOST="${2:-}"
        valid_host "$HOST" || usage
        REDIRECTS="${REDIRECT_HOSTS:--}"
        valid_redirects "$REDIRECTS" "$HOST" || die "REDIRECT_HOSTS must be comma-separated host names other than $HOST"
        SSH_OPTS=(-i "$SSH_KEY" -o BatchMode=yes -o IdentitiesOnly=yes -o ConnectTimeout=15
          -o ServerAliveInterval=15 -o StrictHostKeyChecking=accept-new)
      fi
      DIR="${3:-}"
      "cmd_${cmd//-/_}"
      ;;
    *) usage ;;
  esac
}

# The dispatch is the last thing in the file, so when the server reads this script from stdin
# it has parsed everything before running, and "exec </dev/null" leaves nothing to consume.
if [[ -z ${REFNUSA_SOURCE_ONLY:-} ]]; then
  main "$@"
fi
