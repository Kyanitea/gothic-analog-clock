#!/usr/bin/env bash
set -euo pipefail

# Install the desklet into the current user's Cinnamon desklet directory.
# Usage: ./install.sh

UUID="gothic-analog@local"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
DEST="$DATA_HOME/cinnamon/desklets/$UUID"

install -d "$DEST"
for file in metadata.json desklet.js settings-schema.json; do
    install -m 0644 "$SCRIPT_DIR/$file" "$DEST/$file"
done

echo "Installed $UUID to $DEST"
echo "Enable it from the Desklets app, or reload it if it is already enabled:"
echo "  gdbus call --session --dest org.Cinnamon --object-path /org/Cinnamon --method org.Cinnamon.ReloadXlet '$UUID' 'DESKLET'"
