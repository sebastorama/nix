{ lib, pkgs, ... }:

{
  programs.ssh = {
    enable = true;
    includes = lib.optionals pkgs.stdenv.hostPlatform.isDarwin [ "~/.orbstack/ssh/config" ];
    # Disable deprecated defaults and set ours explicitly
    enableDefaultConfig = false;
    settings = {
      "*" = {
        AddKeysToAgent = "yes";
      };
      "14m3" = {
        hostname = "100.92.56.95";
        user = "sebastorama";
      };
      "nixos-dev" = {
        hostname = "100.88.150.27";
        user = "sebastorama";
      };
      "nixos-hermes" = {
        hostname = "192.168.183.210";
        user = "sebastorama";
      };
    };
  };
}
