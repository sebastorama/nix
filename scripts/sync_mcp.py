"""Register the homelab MCP proxy in each AI client's config without touching other settings."""

import json
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

import tomlkit

MCP_ENTRY_NAME = "homelab"


def register_mcp_in_config(
    config_path: Path, mcp_section_key: str, mcp_entry: dict
) -> None:
    if config_path.is_symlink():
        print(f"Skipping externally managed MCP config: {config_path}", file=sys.stderr)
        return

    is_toml = config_path.suffix == ".toml"
    raw_content = config_path.read_text() if config_path.exists() else ""
    try:
        if is_toml:
            client_config = tomlkit.parse(raw_content)
        else:
            client_config = json.loads(raw_content.strip() or "{}")

        if not isinstance(client_config, dict):
            raise ValueError
        existing_section = client_config.get(mcp_section_key, {})
        if not isinstance(existing_section, dict):
            raise ValueError
    except (ValueError, tomlkit.exceptions.TOMLKitError):
        print(f"Invalid MCP config, leaving it unchanged: {config_path}", file=sys.stderr)
        return

    mcp_entries = client_config.setdefault(mcp_section_key, {})
    if mcp_entries.get(MCP_ENTRY_NAME) == mcp_entry:
        return
    mcp_entries[MCP_ENTRY_NAME] = mcp_entry

    updated_content = (
        tomlkit.dumps(client_config)
        if is_toml
        else json.dumps(client_config, indent=2) + "\n"
    )
    config_path.parent.mkdir(parents=True, exist_ok=True)
    # NamedTemporaryFile uses mode 0600 so client credentials stay private during atomic replace.
    with NamedTemporaryFile(
        mode="w", dir=config_path.parent, delete_on_close=False
    ) as temp_file:
        temp_file.write(updated_content)
        temp_file.close()
        Path(temp_file.name).replace(config_path)


def register_mcp_in_all_clients(home_dir: Path, proxy_command: str) -> None:
    stdio_mcp_entry = {"command": proxy_command, "args": []}
    register_mcp_in_config(
        home_dir / ".codex/config.toml", "mcp_servers", stdio_mcp_entry
    )
    register_mcp_in_config(home_dir / ".claude.json", "mcpServers", stdio_mcp_entry)

    if sys.platform == "darwin":
        claude_desktop_config_path = (
            home_dir / "Library/Application Support/Claude/claude_desktop_config.json"
        )
        register_mcp_in_config(
            claude_desktop_config_path, "mcpServers", stdio_mcp_entry
        )

    opencode_mcp_entry = {"type": "local", "command": [proxy_command], "enabled": True}
    register_mcp_in_config(
        home_dir / ".config/opencode/opencode.json", "mcp", opencode_mcp_entry
    )

    antigravity_config_path = home_dir / ".gemini/config/mcp_config.json"
    register_mcp_in_config(antigravity_config_path, "mcpServers", stdio_mcp_entry)

    t3_antigravity_profiles_dir = home_dir / ".t3/userdata/providers/antigravity"
    for profile_config_dir in t3_antigravity_profiles_dir.glob("*/config"):
        profile_config_path = profile_config_dir / "mcp_config.json"
        points_to_shared_config = (
            profile_config_path.is_symlink()
            and profile_config_path.resolve() == antigravity_config_path.resolve()
        )
        if points_to_shared_config:
            continue

        has_existing_profile_config = (
            profile_config_path.exists() or profile_config_path.is_symlink()
        )
        if has_existing_profile_config:
            register_mcp_in_config(profile_config_path, "mcpServers", stdio_mcp_entry)
        else:
            profile_config_path.symlink_to(antigravity_config_path)


if __name__ == "__main__":
    proxy_command = sys.argv[1]
    register_mcp_in_all_clients(Path.home(), proxy_command)
