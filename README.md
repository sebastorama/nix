# sebastorama's Nix Configuration

Multi-platform Nix flake (`nix-darwin`, `NixOS`, and `Home Manager`) managing macOS laptops, Proxmox NixOS VMs, WSL, and OrbStack environments.

## Flake Targets

| Target | Type | Platform | Rebuild / Apply |
| --- | --- | --- | --- |
| `14m3`, `16m3` | `darwinConfigurations` | `aarch64-darwin` | `sudo darwin-rebuild switch --flake ~/nix#14m3` |
| `nixos-dev` | `nixosConfigurations` | `x86_64-linux` | `sudo nixos-rebuild switch --flake ~/nix#nixos-dev` |
| `nixos-hermes` | `nixosConfigurations` | `x86_64-linux` | `sudo nixos-rebuild switch --flake ~/nix#nixos-hermes` |
| `wsl` | `nixosConfigurations` | `x86_64-linux` | `sudo nixos-rebuild switch --flake ~/nix#wsl` |
| `nixos-orbstack` | `nixosConfigurations` | `aarch64-linux` | `sudo nixos-rebuild switch --flake ~/nix#nixos-orbstack` |
| `sebastorama@wsl` | `homeConfigurations` | `x86_64-linux` | `home-manager switch --flake ~/nix#sebastorama@wsl` |

## Repository Layout

- `flake.nix` — inputs, overlays (`neovim-nightly`, darwin build fixes), and target builders.
- `home.nix` — shared Home Manager config (packages, dotfiles, git, tmux, Herdr + plugins, coding agents).
- `darwin.nix` — macOS system settings and Homebrew casks/brews.
- `zsh.nix` — standalone Zsh module with precompiled `compinit`, `zoxide`, `direnv`, `fzf`, and autosuggestions.
- `ssh.nix` — SSH client configuration.
- `sops.nix` — personal `sops-nix` secrets setup (`secrets/shell.env`).
- `mcp.nix` — `homelab-mcp` proxy wrapper and activation hook calling `scripts/sync_mcp.py`.
- `agent-skills.nix` — installs Matt Pocock (`mp-*`) and personal skills for Claude Code, Codex, pi, and Antigravity.
- `hosts/` — NixOS host definitions (`nixos-dev`, `nixos-hermes`, and shared `common/qemu-vm.nix`).
- `dotfiles/` — tracked dotfiles symlinked out-of-store into `$HOME` (Neovim, Ghostty, Kitty, Hunk, Herdr, Crush, agent rules).
- `skills/` — personal agent skills (`skills/` for all platforms, `skills/darwin/` for macOS-only).
- `scripts/` — helper scripts (`herdr-forward.sh`, `pr-review.sh`, `sync_mcp.py`, `test_sync_mcp.py`).
- `secrets/` — `sops`-encrypted secrets (`shell.env` for personal key, `hermes.yaml` for `nixos-hermes`).
- `ide-open/` — Bun workspace dashboard & IDE link opener service for `nixos-dev` (`open.s77.io`).
- `doc-renamer/` — macOS `launchd` agent (`14m3`) that renames receipts/settlements via Claude + Tesseract.

## Getting Started

Clone with submodules (private submodules require authenticated GitHub SSH access):

```sh
git clone --recurse-submodules <repo-url> ~/nix
```

For existing clones:

```sh
git submodule update --init --recursive
```

### Fresh macOS (`nix-darwin`)

1. Grant Full Disk Access to `Terminal.app`.
2. Install [Homebrew](https://brew.sh/).
3. Install [Determinate Nix](https://github.com/DeterminateSystems/nix-installer).
4. Sign in to the Mac App Store.
5. Restore your personal `age` key (see [Secrets & Homelab MCP](#secrets--homelab-mcp)).
6. Clone this repo to `~/nix` and bootstrap:

```sh
nix run nix-darwin -- switch --flake ~/nix#14m3
```

Use `#16m3` on the 16-inch MacBook.

## Secrets & Homelab MCP

### Personal `age` key & editing secrets

Before the first Home Manager activation, restore your personal `age` key from 1Password to `~/.config/sops/age/keys.txt` with mode `0600`.

Edit literal `NAME=value` entries with:

```sh
sops secrets/shell.env
```

Keep `secrets/shell.env` encrypted in Git. `nixos-hermes` uses a separate host-local key and `secrets/hermes.yaml`.

### How `homelab-mcp` works

At login, `systemd` (Linux) or `launchd` (macOS) runs `sops-nix` to materialize `~/.config/sops-nix/secrets/shell_env`.

Secrets are **not** exported into interactive Zsh sessions. Instead, `homelab-mcp` (`mcp.nix`) reads `MCP_GATEWAY_TOKEN` directly from that file (or falls back to `sops decrypt` if the user service has not run yet) and passes it only to `mcp-proxy` connecting to `https://mcp.s77.io/mcp`. After rotating a token, activate the new generation and restart affected clients.

### Client registration

On Home Manager activation, `scripts/sync_mcp.py` registers the `homelab` MCP proxy in:

- Codex (`~/.codex/config.toml`)
- Claude Code (`~/.claude.json`)
- Claude Desktop on macOS (`~/Library/Application Support/Claude/claude_desktop_config.json`)
- OpenCode (`~/.config/opencode/opencode.json`)
- Antigravity (`~/.gemini/config/mcp_config.json`)
- Existing T3 Antigravity profiles (`~/.t3/userdata/providers/antigravity/*/config/mcp_config.json`)

The script edits only the `homelab` entry and preserves all other client settings. Crush finds `homelab-mcp` on `PATH` via `dotfiles/crush.json`. In a new T3 environment, register `homelab` once with `t3_mcp_server_update` using the profile path from `command -v homelab-mcp` (without resolving it to `/nix/store`) so it follows future generations.

### Verification & tests

On Linux, verify `sops-nix` (the unit exits once secrets are installed):

```sh
systemctl --user show sops-nix -p Result
test -r ~/.config/sops-nix/secrets/shell_env
```

Run the `sync_mcp.py` unit tests in an isolated temp directory without touching your configs:

```sh
uv run --no-project --with tomlkit python -B scripts/test_sync_mcp.py
```

## AI Agents & Skills

- **Global instructions**: `dotfiles/claude-code/CLAUDE.md` is symlinked into Claude Code (`~/.claude/CLAUDE.md`) and as `AGENTS.md` for Codex, pi, and OpenCode. `dotfiles/antigravity/GEMINI.md` is symlinked into Antigravity and T3 Antigravity profiles.
- **Skills**: `agent-skills.nix` installs Matt Pocock's `engineering` and `productivity` skills (prefixed `mp-*`) plus personal skills from `skills/` (and `skills/darwin/` on macOS) across Claude Code, Codex, pi, and Antigravity.

## NixOS VMs (Proxmox)

### `nixos-dev`

Primary Linux development VM (`192.168.183.201`, Proxmox VM `nixos-dev01`) with QEMU guest agent, weekly TRIM, Dropbox, `ide-open`, and full desktop/dev tooling.

Recommended Proxmox hardware settings: **16 GiB RAM**, **8 vCPUs** (type `host`), **VirtIO SCSI single** with I/O thread, **QEMU Agent**, **Discard**, and **SSD emulation** enabled. Keep repositories, worktrees, and the pnpm store on the same local filesystem so pnpm can hard-link packages.

#### Disk & boot layout (`hosts/common/qemu-vm.nix`)

The shared VM layout expects **legacy BIOS on `/dev/sda`** with a single `ext4` root filesystem labeled `nixos` and **no swap** (with GPT + BIOS boot, keep the small unformatted BIOS boot partition required by GRUB).

Fresh install from the NixOS installer (with this repo at `~/nix` and root mounted at `/mnt`):

```sh
sudo nixos-install --flake ~/nix#nixos-dev
```

#### Adopting an existing NixOS VM

1. Clone this repo to `~/nix`.
2. Inspect the current disk layout and boot mode:

   ```sh
   findmnt -no SOURCE,FSTYPE /
   lsblk -o NAME,PATH,SIZE,FSTYPE,LABEL,MOUNTPOINTS
   test -d /sys/firmware/efi && echo UEFI || echo BIOS
   ```

3. Label the `ext4` root partition `nixos` (replace `/dev/sda1` with the actual root partition):

   ```sh
   sudo e2label /dev/sda1 nixos
   sudo udevadm settle
   ls -l /dev/disk/by-label/nixos
   ```

4. If the VM disk is not `/dev/sda` (e.g. `/dev/vda`), set `boot.loader.grub.device` in `hosts/nixos-dev/hardware-configuration.nix`.
5. Rebuild and reboot:

   ```sh
   sudo nixos-rebuild switch --flake ~/nix#nixos-dev
   ```

   After boot, verify services:

   ```sh
   systemctl status qemu-guest-agent
   systemctl list-timers fstrim.timer
   ```

#### UEFI adjustment

For UEFI VMs, label the FAT EFI System Partition `boot` (`sudo fatlabel /dev/sda1 boot`) and replace the `loader.grub` block with:

```nix
boot.loader.systemd-boot.enable = true;
boot.loader.efi.canTouchEfiVariables = true;

fileSystems."/boot" = {
  device = "/dev/disk/by-label/boot";
  fsType = "vfat";
  options = [ "fmask=0077" "dmask=0077" ];
};
```

### `nixos-hermes`

Dedicated hardened NixOS VM (Proxmox VM 102, `192.168.183.210`) running NousResearch Hermes Agent:

- Hermes runs as a hardened `systemd` service under an unprivileged `hermes` user (no `sudo`).
- No Tailscale credentials on the VM (reached via the homelab subnet router at `192.168.183.202`), and `nftables` blocks new outbound connections to private LAN / Tailnet ranges.
- Visual Chromium runs under a separate `browser` user (`:0` XFCE auto-login) with local-only CDP (`127.0.0.1:9222`) and VNC (`:5900`).
- Secrets come from `secrets/hermes.yaml` decrypted with the host-local age key at `/var/lib/sops-nix/key.txt`.

## Tools & Custom Commands

### `herdr-forward`

SSH port-forwarding wrapper for Herdr (`scripts/herdr-forward.sh`):

```sh
herdr-forward nixos-dev --remote-keybindings server
```

Requires SSH key auth and `ss` on the remote host. Polls every 3 seconds and forwards remote loopback/wildcard TCP listeners on ports `1024–65535` to local `127.0.0.1` (skipping occupied local ports and retrying). Logs live in `${XDG_STATE_HOME:-~/.local/state}/herdr-forward/`.

### `pr-review`

Checks out a GitHub PR into an isolated worktree at `~/.review_worktrees/<project>/<PR_NUMBER>/` starting at the merge base with all PR changes unstaged, so you can stage files as you review them (`git diff` shows only what remains):

```sh
pr-review [-f] <PR_NUMBER>
```

### `hunk`

Installed via Nix on Linux and macOS with config linked to `dotfiles/hunk_config.toml`. On macOS, remove any previous Homebrew install with `brew uninstall modem-dev/tap/hunk`.

### `ide-open`

NixOS service on `nixos-dev` (port `8788`, reverse-proxied at `open.s77.io`) providing a workspace dashboard and shareable IDE links, plus the `ide-open-add` CLI helper.

### `doc-renamer`

macOS `launchd` agent enabled on `14m3` that watches `~/Downloads` and `~/Downloads/doc_renamer`, sending bank receipts and settlements to Claude + Tesseract for automatic renaming into `~/Downloads/doc_renamer/output`.
