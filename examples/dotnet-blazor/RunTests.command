#!/bin/zsh
# Double-click on macOS: opens the test dashboard for this example.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.dotnet:$PATH"
exec node ../../runner/bin/cli.mjs
