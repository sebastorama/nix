import json
import tomllib
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from sync_mcp import register_mcp_in_all_clients


class SyncMcpTests(unittest.TestCase):
    def setUp(self):
        temp_dir = TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.home = Path(temp_dir.name)

    def write_config(self, relative_path, content):
        path = self.home / relative_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
        return path

    def test_updates_codex_and_claude_configs_idempotently_preserving_other_settings(self):
        old_command = "/nix/store/old/bin/homelab-mcp"
        profile_command = "/etc/profiles/per-user/me/bin/homelab-mcp"
        codex_config = self.write_config(
            ".codex/config.toml",
            f'[mcp_servers."homelab"]\ncommand = "{old_command}"\n'
            '[mcp_servers.other]\ncommand = "other"\n'
            '[projects."/work"]\ntrust_level = "trusted"\n',
        )
        claude_config = self.write_config(
            ".claude.json",
            json.dumps({"theme": "dark", "mcpServers": {"homelab": {"command": old_command}}}),
        )

        register_mcp_in_all_clients(self.home, profile_command)

        codex_settings = tomllib.loads(codex_config.read_text())
        self.assertEqual(codex_settings["mcp_servers"]["homelab"]["command"], profile_command)
        self.assertEqual(codex_settings["mcp_servers"]["other"]["command"], "other")
        self.assertEqual(codex_settings["projects"]["/work"]["trust_level"], "trusted")
        claude_state = json.loads(claude_config.read_text())
        self.assertEqual(claude_state["theme"], "dark")
        self.assertEqual(claude_state["mcpServers"]["homelab"]["command"], profile_command)
        self.assertEqual(claude_config.stat().st_mode & 0o777, 0o600)

        with patch.object(Path, "replace") as mock_replace:
            register_mcp_in_all_clients(self.home, profile_command)
            mock_replace.assert_not_called()

    def test_symlinks_missing_t3_profile_configs_and_updates_existing_profile_configs(self):
        profile_command = "/profile/bin/homelab-mcp"
        t3_profiles_rel = Path(".t3/userdata/providers/antigravity")
        missing_profile_config = self.home / t3_profiles_rel / "new/config/mcp_config.json"
        missing_profile_config.parent.mkdir(parents=True)
        existing_profile_config = self.write_config(
            t3_profiles_rel / "existing/config/mcp_config.json",
            '{"mcpServers":{"other":{"command":"other"}}}',
        )

        register_mcp_in_all_clients(self.home, profile_command)

        self.assertEqual(
            missing_profile_config.resolve(), self.home / ".gemini/config/mcp_config.json"
        )
        self.assertFalse(existing_profile_config.is_symlink())
        servers = json.loads(existing_profile_config.read_text())["mcpServers"]
        self.assertEqual(servers["other"]["command"], "other")
        self.assertEqual(servers["homelab"]["command"], profile_command)

    def test_leaves_invalid_configs_unchanged_and_syncs_opencode_and_claude_desktop_on_macos(self):
        profile_command = "/Users/me/.nix-profile/bin/homelab-mcp"
        invalid_toml = "[mcp_servers"
        invalid_json = '{"mcpServers":[]}'
        codex_config = self.write_config(".codex/config.toml", invalid_toml)
        claude_config = self.write_config(".claude.json", invalid_json)

        with patch("sys.platform", "darwin"):
            register_mcp_in_all_clients(self.home, profile_command)

        self.assertEqual(codex_config.read_text(), invalid_toml)
        self.assertEqual(claude_config.read_text(), invalid_json)
        opencode_config = self.home / ".config/opencode/opencode.json"
        claude_desktop_config = (
            self.home / "Library/Application Support/Claude/claude_desktop_config.json"
        )
        self.assertEqual(
            json.loads(opencode_config.read_text())["mcp"]["homelab"]["command"],
            [profile_command],
        )
        self.assertEqual(
            json.loads(claude_desktop_config.read_text())["mcpServers"]["homelab"]["command"],
            profile_command,
        )


if __name__ == "__main__":
    unittest.main()
