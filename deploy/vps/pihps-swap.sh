#!/bin/bash
# Root step of the weekly PIHPS refresh. Run by refnusa-pihps.service as ExecStartPost=+/bin/bash (root), nothing else:
# installs the DB, the three food data files and the site that scripts/weekly-pihps.mjs built in
# /var/lib/refnusa-sync/work, restarts refnusa-api, checks /health, and restores the previous files if it fails.
# Touches only /opt/refnusa/app, /var/www/refnusa/site, the work folder and the refnusa-api unit.
# Takes the shared deploy lock, so it never runs while a deploy does.
# The SWAP_* variables exist for the local test (test/deploy-kit.test.mjs); the unit sets none of them.
set -euo pipefail

APP="${SWAP_APP:-/opt/refnusa/app}"
SITE="${SWAP_SITE:-/var/www/refnusa/site}"
WORK="${SWAP_WORK:-/var/lib/refnusa-sync/work}"
LOCK="${SWAP_LOCK:-/var/lock/playgroundserver-deploy.lock}"
HEALTH_URL="${SWAP_HEALTH_URL:-http://127.0.0.1:8788/health}"
DATA_FILES="food-prices-latest.tsv food-prices.meta.json food-prices.tsv"

say() { printf 'pihps-swap: %s\n' "$*"; }

[[ -f $WORK/READY ]] || { say "no READY, nothing to install"; exit 0; }
want=$(sed -n 1p "$WORK/READY")
same_build() { [[ -f $APP/BUILD_ID && $(<"$APP/BUILD_ID") == "$want" ]]; }
same_build || { say "BUILD_ID changed since the build (a deploy happened), skipping"; rm -f "$WORK/READY"; exit 0; }

exec 9>"$LOCK"
flock -w 300 9 || { say "deploy lock busy for 5 minutes, skipping"; exit 0; }
# A deploy may have finished while this waited for the lock.
same_build || { say "BUILD_ID changed while waiting for the lock, skipping"; rm -f "$WORK/READY"; exit 0; }

[[ -f $WORK/app/build/refnusa.db && -f $WORK/site/index.html ]] || { say "work folder is incomplete"; rm -f "$WORK/READY"; exit 1; }
for f in $DATA_FILES; do [[ -f $WORK/app/data/$f ]] || { say "missing data file $f"; rm -f "$WORK/READY"; exit 1; }; done

wait_health() {
  local body re='"status"[[:space:]]*:[[:space:]]*"ok"' _
  for _ in $(seq 1 30); do
    body=$(curl -fs --max-time 2 "$HEALTH_URL" || true)
    [[ $body =~ $re ]] && return 0
    sleep 1
  done
  return 1
}

restore() {
  say "restoring the previous files"
  rm -rf "$SITE.new"
  if [[ -d $SITE.prev ]]; then rm -rf "$SITE"; mv "$SITE.prev" "$SITE"; fi
  if [[ -f $APP/build/refnusa.db.prev ]]; then mv -f "$APP/build/refnusa.db.prev" "$APP/build/refnusa.db"; fi
  for f in $DATA_FILES; do
    if [[ -f $APP/data/$f.prev ]]; then mv -f "$APP/data/$f.prev" "$APP/data/$f"; fi
  done
  systemctl restart refnusa-api || true
  wait_health || say "WARNING: refnusa-api does not answer /health after the restore"
}

# Any command failing from here on (disk full, a missing file) cleans up. Once the new .prev copies exist (swapping=1) it also
# restores them; before that the .prev copies from the last swap are still the only restore point and stay untouched.
swapping=0
clean_new() { rm -rf "$SITE.new" "$APP/build/refnusa.db.new"; for f in $DATA_FILES; do rm -f "$APP/data/$f.new"; done; }
on_error() { trap - ERR; say "a step failed"; if (( swapping )); then restore; else clean_new; fi; rm -f "$WORK/READY"; exit 1; }
trap on_error ERR

# Stage root-owned copies first (cp -P and cp -a never follow a link). The work folder belongs to the unprivileged user,
# so the symlink check runs on these copies, which that user can no longer change.
clean_new
cp -P "$WORK/app/build/refnusa.db" "$APP/build/refnusa.db.new"
for f in $DATA_FILES; do cp -P "$WORK/app/data/$f" "$APP/data/$f.new"; done
cp -a "$WORK/site" "$SITE.new"
if [[ -n $(find "$SITE.new" "$APP/build/refnusa.db.new" "$APP"/data/*.new -type l -print -quit) ]]; then
  say "symlink in the staged copies, refusing"; clean_new; rm -f "$WORK/READY"; exit 1
fi
chmod -R u=rwX,go=rX "$SITE.new" "$APP/build/refnusa.db.new"
chown -R root:root "$SITE.new" "$APP/build/refnusa.db.new"
for f in $DATA_FILES; do chmod 644 "$APP/data/$f.new"; chown root:root "$APP/data/$f.new"; done

# The new copies are staged and checked: only now drop the previous .prev copies and keep the live ones as the new restore point.
rm -f "$APP/build/refnusa.db.prev"; rm -rf "$SITE.prev"
for f in $DATA_FILES; do rm -f "$APP/data/$f.prev"; done
swapping=1
cp -p "$APP/build/refnusa.db" "$APP/build/refnusa.db.prev"
mv "$APP/build/refnusa.db.new" "$APP/build/refnusa.db"
for f in $DATA_FILES; do cp -p "$APP/data/$f" "$APP/data/$f.prev"; mv "$APP/data/$f.new" "$APP/data/$f"; done
mv "$SITE" "$SITE.prev"
mv "$SITE.new" "$SITE"

systemctl restart refnusa-api || true
if ! wait_health; then
  say "refnusa-api did not answer /health within 30 seconds"
  restore
  rm -f "$WORK/READY"
  exit 1
fi

date -u +%FT%TZ >"$WORK/SWAPPED"
rm -f "$WORK/READY"
say "installed the new DB, food data files and site; refnusa-api healthy"
