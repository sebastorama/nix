# Agent skills for Claude Code, Codex, pi and Antigravity:
# - Matt Pocock's skills (github:mattpocock/skills), flattened to <name>/ and
#   prefixed with mp- (mp:<name> in Claude Code).
# - Personal skills under ./skills/<name>/, symlinked directly from this repo
#   so edits take effect immediately without rebuilding.
{ config, lib, pkgs, inputs, ... }:

let
  homeDir = config.home.homeDirectory;
  localSkillsDir = "${homeDir}/nix/skills";

  # Only the groups upstream ships in its plugin.json. deprecated/, misc/ and
  # in-progress/ are left out.
  groups = [ "engineering" "productivity" ];

  # Codex and pi take the skill name from the SKILL.md frontmatter, so the
  # prefix has to go there. Copy instead of symlink so the file is editable.
  # The directory keeps its plain name; Claude Code links it as mp:<name>.
  skills = pkgs.runCommand "mattpocock-skills" { } ''
    mkdir -p "$out"
    for group in ${lib.concatStringsSep " " groups}; do
      for skill in ${inputs.mattpocock-skills}/skills/$group/*/; do
        name="$(basename "$skill")"
        cp -r "$skill" "$out/$name"
        chmod -R u+w "$out/$name"
        sed -i "s/^name: .*/name: mp-$name/" "$out/$name/SKILL.md"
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
  # Link each skill by hand as mp:<name> so they show up as /mp:<name>;
  # that repo's .gitignore skips skills/.
  home.activation.linkMattPocockSkills = lib.hm.dag.entryAfter [ "writeBoundary" ] ''
    dest="${homeDir}/.claude/skills"
    run mkdir -p "$dest"
    run find "$dest" -maxdepth 1 -type l -lname '/nix/store/*-mattpocock-skills/*' -delete
    for skill in ${skills}/*/; do
      run ln -sfn "$skill" "$dest/mp:$(basename "$skill")"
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
