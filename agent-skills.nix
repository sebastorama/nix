# Agent skills for Claude Code, Codex, pi and Antigravity:
# - Matt Pocock's skills (github:mattpocock/skills), flattened to mp-<name>/
#   with matching frontmatter names across every agent.
# - Personal skills under ./skills/<name>/, symlinked directly from this repo
#   so edits take effect immediately without rebuilding.
{ config, lib, pkgs, inputs, ... }:

let
  homeDir = config.home.homeDirectory;
  localSkillsDir = "${homeDir}/nix/skills";

  # Only the groups upstream ships in its plugin.json. deprecated/, misc/ and
  # in-progress/ are left out.
  groups = [ "engineering" "productivity" ];

  # Prefix both the directory name and the SKILL.md frontmatter name with mp-
  # so every agent exposes the same skill identifier and folder == name matches.
  # Copy instead of symlink so SKILL.md is writable during the build.
  skills = pkgs.runCommand "mattpocock-skills" { } ''
    mkdir -p "$out"
    for group in ${lib.concatStringsSep " " groups}; do
      for skill in ${inputs.mattpocock-skills}/skills/$group/*/; do
        name="mp-$(basename "$skill")"
        cp -r "$skill" "$out/$name"
        chmod -R u+w "$out/$name"
        sed -i "1,/^name: /s/^name: .*/name: $name/" "$out/$name/SKILL.md"
      done
    done
  '';
in
{
  # Codex and pi both discover skills here. Keep the directory itself writable
  # (recursive = true) so local skills from ~/nix/skills can live alongside
  # the Nix-managed ones.
  home.file.".agents/skills" = {
    source = skills;
    recursive = true;
  };

  # Antigravity (App, CLI, IDE, ACP) discovers global skills here. Keep the
  # directory itself writable (recursive = true) so local skills can live
  # alongside the Nix-managed ones.
  home.file.".gemini/config/skills" = {
    source = skills;
    recursive = true;
  };

  # Older generations linked .agents/skills and .gemini/config/skills as
  # whole-directory symlinks into the read-only Nix store (before recursive = true).
  # Drop any leftover store symlink before checkLinkTargets so Home Manager
  # creates a real writable directory that linkLocalSkills can write into.
  home.activation.unlinkLegacySkillDirSymlinks = lib.hm.dag.entryBefore [ "checkLinkTargets" ] ''
    for dest in \
      "${homeDir}/.agents/skills" \
      "${homeDir}/.gemini/config/skills"; do
      [ -L "$dest" ] || continue
      case "$(readlink "$dest")" in
        /nix/store/*-home-manager-files/*)
          run rm "$dest"
          ;;
      esac
    done
  '';

  # Claude Code only reads ~/.claude/skills, and ~/.claude is an out-of-store
  # symlink into dotfiles/claude, so home.file cannot nest entries under it.
  # Run after linkGeneration so ~/.claude exists as a symlink on fresh hosts;
  # that repo's .gitignore skips skills/.
  home.activation.linkMattPocockSkills = lib.hm.dag.entryAfter [ "linkGeneration" ] ''
    dest="${homeDir}/.claude/skills"
    run mkdir -p "$dest"
    run find "$dest" -maxdepth 1 -type l -lname '/nix/store/*-mattpocock-skills/*' -delete
    for skill in ${skills}/*/; do
      skill="''${skill%/}"
      run ln -sfn "$skill" "$dest/$(basename "$skill")"
    done
  '';

  # T3 Code runs Antigravity with an isolated GEMINI_HOME per account
  # (~/.t3/userdata/providers/antigravity/<hash>), so link each profile's skills
  # directory to ~/.gemini/config/skills (matching home.nix's GEMINI.md link).
  home.activation.linkT3AntigravitySkills = lib.hm.dag.entryAfter [ "linkGeneration" ] ''
    for dir in "${homeDir}/.t3/userdata/providers/antigravity"/*/config; do
      [ -d "$dir" ] || continue
      skillsLink="$dir/skills"
      if [ -d "$skillsLink" ] && [ ! -L "$skillsLink" ]; then
        [ -z "$(ls -A "$skillsLink")" ] || continue
        run rmdir "$skillsLink"
      fi
      run ln -sfn "${homeDir}/.gemini/config/skills" "$skillsLink"
    done
  '';

  # Link personal skills from ~/nix/skills/<name> into every agent's global
  # skills directory. Run after linkGeneration so recursive home.file targets
  # (.agents/skills, .gemini/config/skills) exist as real directories first.
  home.activation.linkLocalSkills = lib.hm.dag.entryAfter [ "linkGeneration" ] ''
    for dest in \
      "${homeDir}/.agents/skills" \
      "${homeDir}/.gemini/config/skills" \
      "${homeDir}/.claude/skills"; do
      run mkdir -p "$dest"
      run find "$dest" -maxdepth 1 -type l -lname "${localSkillsDir}/*" -delete
      for skill in "${localSkillsDir}"/*/; do
        [ -d "$skill" ] || continue
        skill="''${skill%/}"
        run ln -sfn "$skill" "$dest/$(basename "$skill")"
      done
    done
  '';
}
