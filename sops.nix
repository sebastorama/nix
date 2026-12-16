{
  config,
  inputs,
  lib,
  pkgs,
  ...
}:

let
  ageKeyFile = "${config.home.homeDirectory}/.config/sops/age/keys.txt";
  shellEnvSecret = config.sops.secrets.shell_env;
in
{
  imports = [ inputs.sops-nix.homeManagerModules.sops ];

  home.packages = [
    pkgs.age
    pkgs.sops
  ];
  home.sessionVariables.SOPS_AGE_KEY_FILE = ageKeyFile;

  sops = {
    age.keyFile = ageKeyFile;
    secrets.shell_env = {
      sopsFile = ./secrets/shell.env;
      format = "dotenv";
      key = "";
    };
  };

  # Fall back to decrypting directly when the user service has not run yet
  # (e.g., early GUI clients or standalone WSL without user systemd).
  lib.sops.readShellEnv = ''
    if [[ -r "${shellEnvSecret.path}" ]]; then
      ${pkgs.coreutils}/bin/cat "${shellEnvSecret.path}"
    elif [[ -r "${ageKeyFile}" ]]; then
      SOPS_AGE_KEY_FILE="${ageKeyFile}" ${lib.getExe pkgs.sops} decrypt "${shellEnvSecret.sopsFile}"
    fi
  '';

  # Warn if the age key is missing, and ensure user units reload before sops-nix
  # tries to restart its service on first activation.
  home.activation.checkSopsAgeKey =
    lib.hm.dag.entryBetween [ "sops-nix" ] [ "linkGeneration" "reloadSystemd" "setupLaunchAgents" ]
      ''
        if [[ ! -r "${ageKeyFile}" ]]; then
          warnEcho "Restore your personal age key at ${ageKeyFile} (mode 0600) and activate Home Manager again."
        fi
      '';
}
