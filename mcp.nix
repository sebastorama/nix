{
  config,
  lib,
  pkgs,
  ...
}:

let
  homelabMcp = pkgs.writeShellApplication {
    name = "homelab-mcp";
    text = ''
      unset MCP_GATEWAY_TOKEN API_ACCESS_TOKEN
      while IFS= read -r line || [[ -n $line ]]; do
        if [[ $line == MCP_GATEWAY_TOKEN=* ]]; then
          API_ACCESS_TOKEN=''${line#*=}
          break
        fi
      done < <(${config.lib.sops.readShellEnv})

      if [[ -z "''${API_ACCESS_TOKEN:-}" ]]; then
        echo "homelab-mcp: MCP_GATEWAY_TOKEN unavailable. Check sops-nix and your age key." >&2
        exit 1
      fi

      export API_ACCESS_TOKEN
      exec ${lib.getExe pkgs.mcp-proxy} --transport streamablehttp https://mcp.s77.io/mcp
    '';
  };
  # Use the profile path: GUI clients may have a minimal PATH, and the profile
  # tracks the active generation.
  homelabMcpCommand = "${config.home.profileDirectory}/bin/homelab-mcp";
  python = pkgs.python3.withPackages (ps: [ ps.tomlkit ]);
in
{
  home.packages = [ homelabMcp ];

  home.activation.syncMcpConfigs = lib.hm.dag.entryAfter [ "linkGeneration" "installPackages" ] ''
    run ${python}/bin/python3 ${./scripts/sync_mcp.py} "${homelabMcpCommand}"
  '';
}
