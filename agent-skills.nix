# Agent skills for Claude Code, Codex, pi and Antigravity:
# - Matt Pocock's skills (github:mattpocock/skills), flattened to mp-<name>/
#   with matching frontmatter names across every agent.
# - Personal skills under ./skills/<name>/ (all platforms) and
#   ./skills/darwin/<name>/ (macOS-only), symlinked directly from this repo
#   so edits take effect immediately without rebuilding.
{ config, lib, pkgs, inputs, ... }:

let
  homeDir = config.home.homeDirectory;
  localSkillsDir = "${homeDir}/nix/skills";
  localSkillsDirs =
    [ localSkillsDir ]
    ++ lib.optionals pkgs.stdenv.hostPlatform.isDarwin [ "${localSkillsDir}/darwin" ];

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
  # Codex skips symlinked SKILL.md files. Link each skill directory instead
  # so ~/.agents/skills (Codex and pi) stays writable for personal skills.
  home.activation.linkAgentSkills = lib.hm.dag.entryBetween [ "linkLocalSkills" ] [ "linkGeneration" ] ''
    agentSkillsDir="${homeDir}/.agents/skills"
    run mkdir -p "$agentSkillsDir"
    run find "$agentSkillsDir" -maxdepth 1 -type l -name 'mp-*' \
      -lname '${builtins.storeDir}/*-mattpocock-skills/mp-*' -delete
    run ln -s "${skills}"/mp-* "$agentSkillsDir/"
  '';

  # Claude Code discovers global skills here. Keep the directory writable
  # (recursive = true) so local skills and Claude's own synced/ dir coexist.
  home.file.".claude/skills" = {
    source = skills;
    recursive = true;
  };

  # Antigravity (App, CLI, IDE, ACP) resolves symlinks before checking file
  # permissions and blocks anything whose realpath lands in /nix/store, so
  # materialize real copies of mp-* skills under ~/.gemini/config/skills
  # instead of home.file symlinks.
  home.activation.copyAntigravitySkills = lib.hm.dag.entryAfter [ "linkGeneration" ] ''
    antigravitySkillsDir="${homeDir}/.gemini/config/skills"
    run mkdir -p "$antigravitySkillsDir"

    for existing in "$antigravitySkillsDir"/mp-*; do
      [ -e "$existing" ] || [ -L "$existing" ] || continue
      if [ -d "$existing" ] && [ ! -L "$existing" ]; then
        run chmod -R u+w "$existing"
      fi
      run rm -rf "$existing"
    done

    for skill in "${skills}"/mp-*; do
      [ -d "$skill" ] || continue
      target="$antigravitySkillsDir/$(basename "$skill")"
      run cp -RL "$skill" "$target"
      run chmod -R u+w "$target"
    done
  '';

  # T3 Code runs Antigravity with an isolated GEMINI_HOME per account
  # (~/.t3/userdata/providers/antigravity/<hash>), so link each profile's skills
  # directory to ~/.gemini/config/skills (matching home.nix's GEMINI.md link).
  home.activation.linkT3AntigravitySkills = lib.hm.dag.entryAfter [ "linkGeneration" "copyAntigravitySkills" ] ''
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

  # Link personal skills from ~/nix/skills/<name> (and ~/nix/skills/darwin/<name>
  # on macOS) into every agent's global skills directory. Run after linkGeneration
  # and copyAntigravitySkills so .agents/skills, .claude/skills and
  # .gemini/config/skills exist as real directories first.
  home.activation.linkLocalSkills = lib.hm.dag.entryAfter [ "linkGeneration" "copyAntigravitySkills" ] ''
    for dest in \
      "${homeDir}/.agents/skills" \
      "${homeDir}/.gemini/config/skills" \
      "${homeDir}/.claude/skills"; do
      run mkdir -p "$dest"
      run find "$dest" -maxdepth 1 -type l -lname "${localSkillsDir}/*" -delete
      for srcDir in ${lib.concatMapStringsSep " " lib.escapeShellArg localSkillsDirs}; do
        for skill in "$srcDir"/*/; do
          skill="''${skill%/}"
          [ -f "$skill/SKILL.md" ] || continue
          run ln -sfn "$skill" "$dest/$(basename "$skill")"
        done
      done
    done
  '';
}
