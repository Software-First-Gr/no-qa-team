#!/bin/zsh
# Double-click on macOS: opens the dashboard for the whole repo.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.dotnet:$PATH"
exec node runner/bin/cli.mjs
