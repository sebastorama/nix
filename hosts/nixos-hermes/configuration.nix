# Dedicated hardened NixOS VM for NousResearch Hermes Agent (Proxmox VM 102).
#
# Design highlights:
# - Hermes runs as a hardened systemd service (ProtectSystem=strict,
#   NoNewPrivileges=true, PrivateTmp=true, unprivileged `hermes` user, no sudo)
#   without HERMES_MANAGED=true so settings can be toggled directly in the UI.
# - Minimal blast radius: no Tailscale credentials inside the VM (reached via
#   homelab `proxy` subnet router at 192.168.183.202) and nftables blocks all
#   new outbound connections to private LAN / Tailnet ranges.
# - Visual Chromium runs under a separate unprivileged `browser` user on seat0
#   (:0, XFCE auto-login) with local-only CDP (127.0.0.1:9222) so you can watch
#   live via Proxmox console or VNC (:5900) without loosening Hermes hardening.
# - Secrets are decrypted via sops-nix from ../../secrets/hermes.yaml using the
#   host-local age key at /var/lib/sops-nix/key.txt.
{ config, inputs, hostname, lib, pkgs, ... }:

let
  hostIp = "192.168.183.210";
  gatewayIp = "192.168.183.1";
  cdpPort = 9222;
  dashboardPort = 9119;
  vncPort = 5900;

  hermesPkg = inputs.hermes-agent.packages.${pkgs.stdenv.hostPlatform.system}.default;
  hermesStateDir = "/var/lib/hermes";
  hermesHome = "${hermesStateDir}/.hermes";
  hermesWorkspace = "${hermesStateDir}/workspace";

  defaultHermesConfig = (pkgs.formats.yaml { }).generate "hermes-default-config.yaml" {
    browser.cdp_url = "http://127.0.0.1:${toString cdpPort}";
    terminal.cwd = hermesWorkspace;
    webapp = {
      enabled = true;
      host = hostIp;
      port = dashboardPort;
      public_url = "https://hermes.s77.io";
    };
  };

  hermesChromiumLoop = pkgs.writeShellScript "hermes-chromium-loop" ''
    set -u
    while true; do
      ${pkgs.chromium}/bin/chromium \
        --remote-debugging-address=127.0.0.1 \
        --remote-debugging-port=${toString cdpPort} \
        --user-data-dir="$HOME/.config/chromium-hermes" \
        --no-first-run \
        --no-default-browser-check \
        --disable-background-timer-throttling \
        --start-maximized \
        about:blank || true
      sleep 2
    done
  '';
in
{
  imports = [
    ../common/qemu-vm.nix
    inputs.sops-nix.nixosModules.sops
  ];

  # ── Networking & strict egress isolation ──────────────────────────────────
  networking = {
    hostName = hostname;
    useDHCP = false;
    useNetworkd = true;
    nameservers = [ "1.1.1.1" "9.9.9.9" ];

    nftables = {
      enable = true;
      tables.egress-isolation = {
        family = "inet";
        content = ''
          chain output {
            type filter hook output priority filter; policy accept;

            # Allow loopback (Chromium CDP on 127.0.0.1:9222, local IPC).
            oifname "lo" accept

            # Allow replies to inbound sessions (SSH, VNC, Hermes Dashboard).
            ct state established,related accept

            # Keep IPv6 neighbor discovery working if the LAN advertises IPv6.
            icmpv6 type { nd-router-solicit, nd-neighbor-solicit, nd-neighbor-advert } accept

            # Block all new outbound connections to private LAN / Tailnet / link-local.
            ip daddr {
              10.0.0.0/8,
              100.64.0.0/10,
              169.254.0.0/16,
              172.16.0.0/12,
              192.168.0.0/16
            } counter reject with icmp type admin-prohibited

            ip6 daddr {
              fc00::/7,
              fe80::/10
            } counter reject with icmpv6 type admin-prohibited
          }
        '';
      };
    };

    firewall = {
      enable = true;
      allowedTCPPorts = [
        22
        vncPort
        dashboardPort
      ];
    };
  };

  systemd.network = {
    enable = true;
    networks."10-lan" = {
      matchConfig.Name = "en*";
      address = [ "${hostIp}/24" ];
      routes = [ { Gateway = gatewayIp; } ];
      networkConfig.DNS = [ "1.1.1.1" "9.9.9.9" ];
    };
  };

  services.resolved.enable = false;

  # ── Locale & timezone ─────────────────────────────────────────────────────
  time.timeZone = "America/Porto_Velho";
  i18n = {
    defaultLocale = "en_US.UTF-8";
    extraLocaleSettings = {
      LC_ADDRESS = "pt_BR.UTF-8";
      LC_IDENTIFICATION = "pt_BR.UTF-8";
      LC_MEASUREMENT = "pt_BR.UTF-8";
      LC_MONETARY = "pt_BR.UTF-8";
      LC_NAME = "pt_BR.UTF-8";
      LC_NUMERIC = "pt_BR.UTF-8";
      LC_PAPER = "pt_BR.UTF-8";
      LC_TELEPHONE = "pt_BR.UTF-8";
      LC_TIME = "pt_BR.UTF-8";
    };
  };

  # ── Proxmox guest & lightweight visual display for Chromium ───────────────
  hardware.graphics.enable = true;

  services = {
    qemuGuest.enable = true;
    fstrim = {
      enable = true;
      interval = "weekly";
    };

    openssh = {
      enable = true;
      openFirewall = true;
      settings = {
        PermitRootLogin = "no";
        PasswordAuthentication = false;
      };
    };

    displayManager = {
      defaultSession = "xfce";
      autoLogin = {
        enable = true;
        user = "browser";
      };
    };

    xserver = {
      enable = true;
      videoDrivers = [ "modesetting" ];
      xkb = {
        layout = "us";
        variant = "alt-intl";
      };
      displayManager.lightdm.enable = true;
      desktopManager.xfce = {
        enable = true;
        enableScreensaver = false;
      };
    };
  };

  # Autostart visible Chromium inside the `browser` XFCE session on :0.
  environment.etc."xdg/autostart/hermes-chromium.desktop".text = ''
    [Desktop Entry]
    Type=Application
    Name=Hermes Chromium
    Exec=${hermesChromiumLoop}
    OnlyShowIn=XFCE;
    X-GNOME-Autostart-enabled=true
  '';

  # Mirror seat0 (:0) over VNC so macOS Screen Sharing or Guacamole can watch
  # the exact same live Chromium window shown in Proxmox's console.
  systemd.services.x11vnc-seat0 = {
    description = "VNC mirror of seat0 (:0) for watching Hermes Chromium";
    wantedBy = [ "graphical.target" ];
    after = [ "display-manager.service" ];
    serviceConfig = {
      User = "browser";
      Group = "users";
      ExecStart = lib.concatStringsSep " " [
        "${pkgs.x11vnc}/bin/x11vnc"
        "-display :0"
        "-auth /home/browser/.Xauthority"
        "-forever"
        "-shared"
        "-nopw"
        "-noxdamage"
        "-rfbport ${toString vncPort}"
      ];
      Restart = "always";
      RestartSec = 3;
    };
  };

  # ── Secrets (sops-nix) ────────────────────────────────────────────────────
  sops = {
    defaultSopsFile = ../../secrets/hermes.yaml;
    age = {
      keyFile = "/var/lib/sops-nix/key.txt";
      sshKeyPaths = [ ];
    };
    secrets = {
      dashboard_token = {
        owner = "hermes";
        group = "hermes";
        mode = "0400";
        restartUnits = [ "hermes-agent.service" ];
      };
      env = {
        owner = "hermes";
        group = "hermes";
        mode = "0400";
        restartUnits = [ "hermes-agent.service" ];
      };
    };
  };

  # ── Hermes Agent (hardened systemd service + UI-editable config) ──────────
  # We intentionally avoid the upstream NixOS module's HERMES_MANAGED=true lock
  # so every toggle in https://hermes.s77.io (live mode, model, channels, etc.)
  # can be changed directly in the web UI while keeping full OS hardening.
  systemd.tmpfiles.rules = [
    "d ${hermesStateDir} 2770 hermes hermes - -"
    "d ${hermesHome} 2770 hermes hermes - -"
    "d ${hermesWorkspace} 2770 hermes hermes - -"
  ];

  environment.variables.HERMES_HOME = hermesHome;

  systemd.services.hermes-agent = {
    description = "Hermes Agent Gateway & Webapp";
    wantedBy = [ "multi-user.target" ];
    after = [
      "network-online.target"
      "linger-users.service"
    ];
    wants = [
      "network-online.target"
      "linger-users.service"
    ];

    environment = {
      HOME = hermesStateDir;
      HERMES_HOME = hermesHome;
      HERMES_DASHBOARD_SESSION_TOKEN = "file:${config.sops.secrets.dashboard_token.path}";
    };

    path = with pkgs; [
      bashInteractive
      coreutils
      findutils
      git
      gnugrep
      gnused
      systemd
    ];

    preStart = ''
      # Seed initial config only on a fresh install; preserve all UI/CLI edits.
      if [ ! -f "${hermesHome}/config.yaml" ]; then
        cp "${defaultHermesConfig}" "${hermesHome}/config.yaml"
        chmod 0660 "${hermesHome}/config.yaml"
      fi

      # Wait briefly for the lingering systemd user bus used by cron workers.
      for _ in $(seq 1 50); do
        [ -S "/run/user/$(id -u)/bus" ] && break
        sleep 0.2
      done
    '';

    serviceConfig = {
      User = "hermes";
      Group = "hermes";
      WorkingDirectory = hermesWorkspace;
      EnvironmentFile = config.sops.secrets.env.path;
      ExecStart = "${hermesPkg}/bin/hermes gateway";
      Restart = "always";
      RestartSec = 5;
      UMask = "0007";

      # OS-level hardening: read-only system, writable only under /var/lib/hermes.
      NoNewPrivileges = true;
      ProtectSystem = "strict";
      ProtectHome = false;
      ReadWritePaths = [ hermesStateDir ];
      PrivateTmp = true;
    };
  };

  # ── Users ─────────────────────────────────────────────────────────────────
  security.sudo.wheelNeedsPassword = false;

  users.groups.hermes = { };

  users.users = {
    hermes = {
      isSystemUser = true;
      group = "hermes";
      home = hermesStateDir;
      createHome = true;
      shell = pkgs.bashInteractive;
      # Required for restart-safe cron workers via `systemd-run --user --scope`.
      linger = true;
    };

    sebastorama = {
      isNormalUser = true;
      description = "Sebastião Giacheto Ferreira Júnior";
      extraGroups = [
        "wheel"
        "hermes"
      ];
      shell = pkgs.zsh;
      openssh.authorizedKeys.keys = [
        "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBKRZxH/8/sjYwFTS9+uyWOdMwib/Kv3KPFaI8pcTHN5 codex-nixos-installer"
        "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIH8DdVdEsmE9hGP/6yC+sZ4Ix0an396qftBkcJp3z5c"
        "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDwykIGU6WlKI+BDd7AEOgnakiUxbhn2cHf8MEmVJewi sebastorama@gmail.com (nixos-dev)"
      ];
    };

    # Dedicated unprivileged desktop account for the visible Chromium window.
    # No wheel/sudo, no hermes group, no SSH keys.
    browser = {
      isNormalUser = true;
      description = "Hermes Visual Browser Session";
      extraGroups = [ ];
    };
  };

  # ── Minimal admin tooling (no heavy home.nix dev stack) ───────────────────
  programs.zsh.enable = true;

  environment.systemPackages = with pkgs; [
    age
    chromium
    curl
    ghostty.terminfo
    git
    hermesPkg
    htop
    rsync
    sops
    vim
    wget
    x11vnc
  ];

  nix.settings = {
    experimental-features = [
      "nix-command"
      "flakes"
    ];
    trusted-users = [
      "root"
      "@wheel"
    ];
  };

  system.stateVersion = "26.05";
}
