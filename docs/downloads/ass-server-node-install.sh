#!/usr/bin/env bash
set -euo pipefail

# A.S.S. Linux node bootstrap. SSH is the management transport; no inbound
# HTTP agent, cloud account, or password is created by this installer.
if [[ "${EUID}" -ne 0 ]]; then
  echo "Run with sudo: sudo ./install-node.sh"
  exit 1
fi

TARGET_USER="${SUDO_USER:-}"
if [[ -z "$TARGET_USER" || "$TARGET_USER" == "root" ]]; then
  TARGET_USER="$(logname 2>/dev/null || true)"
fi
if [[ -z "$TARGET_USER" || "$TARGET_USER" == "root" ]] || ! id "$TARGET_USER" >/dev/null 2>&1; then
  echo "Could not determine the non-root Linux account that should receive SSH access."
  echo "Run this script with sudo from the account you use to administer this server."
  exit 1
fi

echo "A.S.S. Linux node setup"
echo "Target account: $TARGET_USER"
echo "This installs/enables OpenSSH Server and a local system-information command."
echo "It does not disable password login, alter your firewall, expose ports, or install a desktop."
echo
read -r -p "Paste the gaming PC's SSH public key (ssh-ed25519 ...), or leave blank to skip key setup: " PUBLIC_KEY
if [[ -n "$PUBLIC_KEY" ]]; then
  case "$PUBLIC_KEY" in
    ssh-ed25519\ *|ecdsa-sha2-nistp256\ *|ecdsa-sha2-nistp384\ *|ecdsa-sha2-nistp521\ *|ssh-rsa\ *) ;;
    *) echo "That does not look like a supported SSH public key."; exit 1 ;;
  esac
fi

if command -v apt-get >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update
  apt-get install -y openssh-server python3
  SSH_SERVICE="ssh"
elif command -v dnf >/dev/null 2>&1; then
  dnf install -y openssh-server python3
  SSH_SERVICE="sshd"
elif command -v pacman >/dev/null 2>&1; then
  pacman -Sy --needed --noconfirm openssh python
  SSH_SERVICE="sshd"
elif command -v zypper >/dev/null 2>&1; then
  zypper --non-interactive install openssh python3
  SSH_SERVICE="sshd"
elif command -v apk >/dev/null 2>&1; then
  apk add openssh-server python3
  SSH_SERVICE="sshd"
else
  echo "Unsupported package manager. Install OpenSSH Server and Python 3 manually."
  exit 1
fi

USER_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6)"
if [[ -z "$USER_HOME" || ! -d "$USER_HOME" ]]; then
  echo "Could not resolve home directory for $TARGET_USER."
  exit 1
fi

if [[ -n "$PUBLIC_KEY" ]]; then
  SSH_DIR="$USER_HOME/.ssh"
  install -d -m 700 -o "$TARGET_USER" -g "$(id -gn "$TARGET_USER")" "$SSH_DIR"
  AUTH_KEYS="$SSH_DIR/authorized_keys"
  touch "$AUTH_KEYS"
  chown "$TARGET_USER:$(id -gn "$TARGET_USER")" "$AUTH_KEYS"
  chmod 600 "$AUTH_KEYS"
  if ! grep -Fqx -- "$PUBLIC_KEY" "$AUTH_KEYS"; then
    printf '%s\n' "$PUBLIC_KEY" >> "$AUTH_KEYS"
  fi
fi

install -d -m 755 /usr/local/bin
cat > /usr/local/bin/ass-server-info <<'INFO'
#!/usr/bin/env bash
set -euo pipefail
echo "A.S.S. Linux node"
echo "Hostname: $(hostname)"
echo "OS: $(. /etc/os-release 2>/dev/null; echo "${PRETTY_NAME:-Linux}")"
echo "Kernel: $(uname -sr)"
echo "Architecture: $(uname -m)"
echo
echo "Uptime:"
uptime -p 2>/dev/null || uptime
echo
echo "CPU:"
if command -v lscpu >/dev/null 2>&1; then lscpu | awk -F: '/Model name|CPU\(s\)/ {gsub(/^[ \t]+/, "", $2); print $1 ": " $2; if (++n == 2) exit}'; else grep -m1 'model name' /proc/cpuinfo 2>/dev/null || true; fi
echo
echo "Memory:"
free -h 2>/dev/null || awk '/MemTotal|MemAvailable/ {print}' /proc/meminfo
echo
echo "Storage:"
df -hT -x tmpfs -x devtmpfs 2>/dev/null | head -n 8
echo
echo "Network:"
ip -brief address 2>/dev/null || hostname -I
INFO
chmod 755 /usr/local/bin/ass-server-info

SSHD_CONFIG_DIR="/etc/ssh/sshd_config.d"
if [[ -d "$SSHD_CONFIG_DIR" ]]; then
  cat > "$SSHD_CONFIG_DIR/60-ass-server-node.conf" <<'SSHCFG'
# Managed by A.S.S. Linux node installer.
PubkeyAuthentication yes
PermitRootLogin no
SSHCFG
  chmod 644 "$SSHD_CONFIG_DIR/60-ass-server-node.conf"
fi

if command -v sshd >/dev/null 2>&1; then
  sshd -t
fi
if command -v systemctl >/dev/null 2>&1; then
  systemctl enable --now "$SSH_SERVICE"
  systemctl reload "$SSH_SERVICE" 2>/dev/null || systemctl restart "$SSH_SERVICE"
elif command -v rc-update >/dev/null 2>&1 && command -v rc-service >/dev/null 2>&1; then
  rc-update add "$SSH_SERVICE" default
  rc-service "$SSH_SERVICE" start
else
  echo "OpenSSH was installed, but no supported service manager was found."
  echo "Enable and start the SSH daemon using your distribution's service manager."
  exit 1
fi

echo
echo "Node setup complete."
echo "SSH account: $TARGET_USER"
echo "SSH port: 22 (unless your existing sshd configuration changes it)"
echo "Local addresses:"
hostname -I 2>/dev/null || true
echo
echo "Run 'ass-server-info' after connecting."
echo "IMPORTANT: Password authentication was not disabled. First verify key login from the gaming PC."
echo "Only after confirming key login should you consider disabling password authentication."

# Optional embedded graphical desktop bridge. It is intentionally loopback-only:
# Owner creates an SSH local-forward to 127.0.0.1:6080, and noVNC carries the
# desktop inside the Owner WebView. No external relay or public VNC port is used.
if command -v apt-get >/dev/null 2>&1; then
  echo
  read -r -p "Install A.S.S. embedded desktop access (x11vnc + noVNC)? [Y/n]: " INSTALL_DESKTOP
  if [[ ! "$INSTALL_DESKTOP" =~ ^[Nn]$ ]]; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get install -y x11vnc novnc websockify
    NOVNC_ROOT="/usr/share/novnc"
    if [[ ! -f "$NOVNC_ROOT/vnc.html" ]]; then
      echo "noVNC was installed but /usr/share/novnc/vnc.html was not found. Desktop bridge was not enabled."
    else
      echo
      echo "Choose a VNC password for the embedded desktop. VNC passwords are limited to 8 characters."
      echo "This password is only accepted through your authenticated SSH tunnel; VNC itself stays on localhost."
      while true; do
        read -r -s -p "VNC desktop password (6-8 characters): " VNC_PASSWORD; echo
        read -r -s -p "Confirm VNC password: " VNC_PASSWORD_CONFIRM; echo
        if [[ "$VNC_PASSWORD" == "$VNC_PASSWORD_CONFIRM" && ${#VNC_PASSWORD} -ge 6 && ${#VNC_PASSWORD} -le 8 ]]; then break; fi
        echo "Passwords must match and contain 6-8 characters. Try again."
      done
      install -d -m 700 /etc/ass-server
      x11vnc -storepasswd "$VNC_PASSWORD" /etc/ass-server/vnc.pass >/dev/null
      chmod 600 /etc/ass-server/vnc.pass
      unset VNC_PASSWORD VNC_PASSWORD_CONFIRM

      cat > /etc/systemd/system/ass-vnc.service <<'VNCSVC'
[Unit]
Description=A.S.S. local Linux desktop capture (VNC)
After=display-manager.service graphical.target
Wants=graphical.target

[Service]
Type=simple
ExecStart=/usr/bin/x11vnc -display :0 -auth guess -rfbauth /etc/ass-server/vnc.pass -localhost -rfbport 5900 -forever -shared -noxdamage -repeat
Restart=on-failure
RestartSec=5

[Install]
WantedBy=graphical.target
VNCSVC
      cat > /etc/systemd/system/ass-novnc.service <<'NOVNCSVC'
[Unit]
Description=A.S.S. local noVNC WebSocket bridge
After=ass-vnc.service
Wants=ass-vnc.service

[Service]
Type=simple
ExecStart=/usr/bin/websockify --web=/usr/share/novnc 127.0.0.1:6080 127.0.0.1:5900
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
NOVNCSVC
      systemctl daemon-reload
      systemctl enable ass-vnc.service ass-novnc.service
      systemctl restart ass-vnc.service ass-novnc.service
      echo "Embedded desktop bridge installed. VNC :5900 and noVNC :6080 bind to localhost only."
      echo "If the desktop is not on :0, edit /etc/systemd/system/ass-vnc.service and change -display :0."
    fi
  else
    echo "Skipping graphical desktop bridge. SSH terminal access remains available."
  fi
else
  echo "Embedded desktop bridge auto-install currently supports Debian/Ubuntu (APT). SSH terminal access is installed."
fi
