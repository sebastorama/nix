set -euo pipefail

usage() {
  echo "Usage: ide-open-add [path] [label] [--ide <ide>] [--host <host>] [--notes <notes>]" >&2
  echo "  IDEs: antigravity-ide (default), vscode, cursor, codenix" >&2
}

base_url="${IDE_OPEN_URL:-http://127.0.0.1:8788}"
raw_path=""
label=""
ide=""
host=""
notes=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    --ide)
      ide="${2:?missing value for --ide}"
      shift 2
      ;;
    --host)
      host="${2:?missing value for --host}"
      shift 2
      ;;
    --notes)
      notes="${2:?missing value for --notes}"
      shift 2
      ;;
    --label)
      label="${2:?missing value for --label}"
      shift 2
      ;;
    -*)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
    *)
      if [[ -z "$raw_path" ]]; then
        raw_path="$1"
      elif [[ -z "$label" ]]; then
        label="$1"
      else
        echo "Unexpected argument: $1" >&2
        usage
        exit 1
      fi
      shift
      ;;
  esac
done

if [[ -z "$raw_path" ]]; then
  raw_path="."
fi

resolved_path="$(realpath -m "$raw_path")"

payload="$(jq -n \
  --arg path "$resolved_path" \
  --arg label "$label" \
  --arg ide "$ide" \
  --arg host "$host" \
  --arg notes "$notes" \
  '
    { path: $path }
    + (if $label != "" then { label: $label } else {} end)
    + (if $ide != "" then { ide: $ide } else {} end)
    + (if $host != "" then { host: $host } else {} end)
    + (if $notes != "" then { notes: $notes } else {} end)
  '
)"

response="$(curl -fsS \
  -X POST \
  -H "Content-Type: application/json" \
  -d "$payload" \
  "${base_url%/}/api/refs")"

open_url="$(printf '%s' "$response" | jq -r '.openUrl')"
if [[ -z "$open_url" || "$open_url" == "null" ]]; then
  echo "Unexpected response: $response" >&2
  exit 1
fi

printf '%s\n' "$open_url"
