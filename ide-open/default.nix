# ide-open: IDE link opener & workspace dashboard, reverse-proxied as
# open.s77.io by the homelab Caddy host.
#
# Everything is in this folder:
#   default.nix      the NixOS module (package, CLI, systemd service, firewall)
#   ide-open-add.sh  CLI helper to register a path and print its shareable URL
#   src/             Bun HTTP server and UI
{ hostname, lib, pkgs, ... }:

let
  user = "sebastorama";
  homeDir = "/home/${user}";
  port = 8788;
  proxyAddress = "192.168.183.202";

  ideOpenApp = pkgs.stdenvNoCC.mkDerivation {
    pname = "ide-open";
    version = "0.1.0";
    src = lib.fileset.toSource {
      root = ./.;
      fileset = lib.fileset.unions [
        ./package.json
        ./tsconfig.json
        ./src
      ];
    };
    dontBuild = true;
    installPhase = ''
      mkdir -p $out/share/ide-open $out/bin
      cp -r package.json tsconfig.json src $out/share/ide-open/
      cat > $out/bin/ide-open <<EOF
      #!${pkgs.runtimeShell}
      exec ${pkgs.bun}/bin/bun run $out/share/ide-open/src/index.ts "\$@"
      EOF
      chmod +x $out/bin/ide-open
    '';
  };

  ideOpenAdd = pkgs.writeShellApplication {
    name = "ide-open-add";
    runtimeInputs = with pkgs; [
      coreutils
      curl
      jq
    ];
    text = builtins.readFile ./ide-open-add.sh;
  };
in
{
  systemd.services.ide-open = {
    description = "IDE link opener & workspace dashboard (ide-open) on :${toString port}";
    wantedBy = [ "multi-user.target" ];
    wants = [ "network-online.target" ];
    after = [ "network-online.target" ];
    environment = {
      HOST = "0.0.0.0";
      PORT = toString port;
      DB_PATH = "${homeDir}/.local/share/ide-open/refs.db";
      PUBLIC_BASE_URL = "https://open.s77.io";
      DEFAULT_SSH_HOST = hostname;
      WORKTREES_DIRS = "${homeDir}/.herdr/worktrees:${homeDir}/.t3/worktrees";
      PROJECTS_DIR = "${homeDir}/dev";
      EXTRA_PROJECTS = "${homeDir}/nix";
    };
    serviceConfig = {
      User = user;
      Group = "users";
      WorkingDirectory = homeDir;
      ExecStart = "${ideOpenApp}/bin/ide-open";
      Restart = "always";
      RestartSec = 5;
    };
  };

  # Allow port 8788 (ide-open) only from the homelab Caddy proxy; localhost is
  # already permitted via the loopback rule in nixos-fw.
  networking.firewall.extraCommands = ''
    iptables -w -A nixos-fw -p tcp -s ${proxyAddress} --dport ${toString port} -j nixos-fw-accept
  '';

  environment.systemPackages = [ ideOpenAdd ];
}
