#!/bin/zsh
# Turn the 30-minute auto-refresh on or off, or show its status.
#   pnpm refresh:on | pnpm refresh:off | pnpm refresh:status
set -eu
LABEL="com.rinklab.refresh"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
REPO="${0:A:h:h}"
LOGS="$REPO/.logs"
DOMAIN="gui/$(id -u)"

loaded() { launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; }

case "${1:-status}" in
  on)
    mkdir -p "$LOGS" "$HOME/Library/LaunchAgents"
    chmod +x "$REPO/scripts/refresh-job.sh"
    cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/zsh</string><string>$REPO/scripts/refresh-job.sh</string></array>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>StartInterval</key><integer>1800</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$LOGS/refresh.log</string>
  <key>StandardErrorPath</key><string>$LOGS/refresh.log</string>
  <key>ProcessType</key><string>Background</string>
</dict>
</plist>
PLIST
    loaded && launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    launchctl bootstrap "$DOMAIN" "$PLIST"
    echo "Auto-refresh is ON: runs now and every 30 minutes while you're logged in."
    echo "Turn it off with: pnpm refresh:off"
    ;;
  off)
    loaded && launchctl bootout "$DOMAIN/$LABEL" || true
    rm -f "$PLIST"
    echo "Auto-refresh is OFF (agent unloaded and removed)."
    ;;
  status)
    if loaded; then echo "Auto-refresh: ON (every 30 minutes)"; else echo "Auto-refresh: OFF"; fi
    if [[ -f "$LOGS/last-run.json" ]]; then
      node -e '
        const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
        const mins = Math.round((Date.now() - Date.parse(r.at)) / 60000);
        console.log(`Last run:     ${new Date(r.at).toLocaleString()} (${mins} min ago)`);
        console.log(`Last result:  ${r.status}${r.message ? " - " + r.message : ""}`);
      ' "$LOGS/last-run.json"
    else
      echo "Last run:     never"
    fi
    echo "Log:          $LOGS/refresh.log"
    ;;
  *) echo "usage: refresh-ctl.sh on|off|status"; exit 2 ;;
esac
