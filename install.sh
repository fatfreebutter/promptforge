#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MCP_SERVER_PATH="${REPO_DIR}/src/mcp/server.mjs"

INSTALL_CLAUDE=0
INSTALL_CODEX=0
INSTALL_ANTIGRAVITY=0
INSTALL_CURSOR=0
INSTALL_CLI=0
DRY_RUN=0

usage() {
  cat <<'EOF'
PromptForge Installer

Usage:
  ./install.sh [OPTIONS]

Options:
  --all           Install adapters for Claude Code, Codex, Antigravity, Cursor, and link CLI
  --claude        Install Claude Code slash command (~/.claude/commands/optimize.md)
  --codex         Install Codex skill (~/.codex/skills/promptforge/SKILL.md)
  --antigravity   Install Antigravity skill (~/.agents/skills/promptforge/SKILL.md)
  --cursor        Install Cursor rule (.cursor/rules/promptforge.mdc or ~/.cursor/rules/promptforge.mdc)
  --cli           Link the `promptforge` CLI globally via `npm link`
  --dry-run       Show what would be installed without modifying any files
  -h, --help      Show this help message
EOF
}

if [[ $# -eq 0 ]]; then
  usage
  exit 0
fi

while [[ $# -gt 0 ]]; do
  case "$1" in
    --all)
      INSTALL_CLAUDE=1
      INSTALL_CODEX=1
      INSTALL_ANTIGRAVITY=1
      INSTALL_CURSOR=1
      INSTALL_CLI=1
      ;;
    --claude)
      INSTALL_CLAUDE=1
      ;;
    --codex)
      INSTALL_CODEX=1
      ;;
    --antigravity)
      INSTALL_ANTIGRAVITY=1
      ;;
    --cursor)
      INSTALL_CURSOR=1
      ;;
    --cli)
      INSTALL_CLI=1
      ;;
    --dry-run)
      DRY_RUN=1
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      echo "" >&2
      usage >&2
      exit 1
      ;;
  esac
  shift
done

if [[ $INSTALL_CLAUDE -eq 0 && $INSTALL_CODEX -eq 0 && $INSTALL_ANTIGRAVITY -eq 0 && $INSTALL_CURSOR -eq 0 && $INSTALL_CLI -eq 0 ]]; then
  echo "No install target specified." >&2
  usage >&2
  exit 1
fi

install_file() {
  local src="$1"
  local dest="$2"
  local label="$3"

  if [[ ! -f "$src" ]]; then
    echo "Error: source file not found: $src" >&2
    exit 1
  fi

  if [[ $DRY_RUN -eq 1 ]]; then
    if [[ -f "$dest" ]] && cmp -s "$src" "$dest"; then
      echo "[dry-run] ${label}: already up to date at ${dest}"
    else
      echo "[dry-run] ${label}: would copy ${src} -> ${dest}"
    fi
    return 0
  fi

  mkdir -p "$(dirname "$dest")"
  if [[ -f "$dest" ]] && cmp -s "$src" "$dest"; then
    echo "[ok] ${label}: already up to date (${dest})"
  else
    cp "$src" "$dest"
    echo "[installed] ${label}: ${dest}"
  fi
}

print_mcp_snippet() {
  local title="$1"
  local config_path="$2"
  cat <<EOF

--- ${title} MCP Config (${config_path}) ---
Add this entry under "mcpServers" (existing entries are preserved):
{
  "mcpServers": {
    "promptforge": {
      "command": "node",
      "args": [
        "${MCP_SERVER_PATH}"
      ]
    }
  }
}
EOF
}

if [[ $DRY_RUN -eq 1 ]]; then
  echo "Running in --dry-run mode. No files will be modified."
  echo ""
fi

if [[ $INSTALL_CLAUDE -eq 1 ]]; then
  install_file \
    "${REPO_DIR}/adapters/claude-code/optimize.md" \
    "${HOME}/.claude/commands/optimize.md" \
    "Claude Code (/optimize)"
fi

if [[ $INSTALL_CODEX -eq 1 ]]; then
  install_file \
    "${REPO_DIR}/adapters/codex/SKILL.md" \
    "${HOME}/.codex/skills/promptforge/SKILL.md" \
    "Codex Skill (promptforge-optimizer)"
fi

if [[ $INSTALL_ANTIGRAVITY -eq 1 ]]; then
  install_file \
    "${REPO_DIR}/adapters/antigravity/SKILL.md" \
    "${HOME}/.agents/skills/promptforge/SKILL.md" \
    "Antigravity Skill (promptforge)"
fi

if [[ $INSTALL_CURSOR -eq 1 ]]; then
  if [[ -d "${PWD}/.cursor" && "${PWD}" != "${REPO_DIR}" ]]; then
    CURSOR_DEST="${PWD}/.cursor/rules/promptforge.mdc"
  else
    CURSOR_DEST="${HOME}/.cursor/rules/promptforge.mdc"
  fi
  install_file \
    "${REPO_DIR}/adapters/cursor/promptforge.mdc" \
    "${CURSOR_DEST}" \
    "Cursor Rule (promptforge.mdc)"
fi

if [[ $INSTALL_CLI -eq 1 ]]; then
  if [[ $DRY_RUN -eq 1 ]]; then
    echo "[dry-run] CLI: would run 'npm link' in ${REPO_DIR} (if npm and bin/promptforge.mjs are present)"
  else
    if ! command -v npm >/dev/null 2>&1; then
      echo "[skip] CLI: npm not found in PATH. Run 'node ${REPO_DIR}/bin/promptforge.mjs' directly."
    elif [[ ! -f "${REPO_DIR}/bin/promptforge.mjs" ]]; then
      echo "[skip] CLI: ${REPO_DIR}/bin/promptforge.mjs not found."
    else
      if (cd "${REPO_DIR}" && npm link >/dev/null 2>&1); then
        echo "[installed] CLI: linked 'promptforge' globally via npm link"
      else
        echo "[warn] CLI: 'npm link' failed (permissions or prefix). You can run 'sudo npm link' or add ${REPO_DIR}/bin to your PATH."
      fi
    fi
  fi
fi

# Print non-destructive MCP setup snippets for selected agents
if [[ $INSTALL_CLAUDE -eq 1 ]]; then
  print_mcp_snippet "Claude Code" "~/.claude.json or .mcp.json"
fi

if [[ $INSTALL_CODEX -eq 1 ]]; then
  cat <<EOF

--- Codex MCP / AGENTS.md ---
1. Optional project rule: append adapters/codex/AGENTS.md to your repo's AGENTS.md.
2. MCP config (~/.codex/config.toml):
[mcp_servers.promptforge]
command = "node"
args = ["${MCP_SERVER_PATH}"]
EOF
fi

if [[ $INSTALL_ANTIGRAVITY -eq 1 ]]; then
  print_mcp_snippet "Antigravity" "~/.gemini/antigravity/mcp_config.json"
fi

if [[ $INSTALL_CURSOR -eq 1 ]]; then
  print_mcp_snippet "Cursor" "~/.cursor/mcp.json"
fi

echo ""
echo "Done."
