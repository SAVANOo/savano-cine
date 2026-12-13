# Builds the optional Go torrent engine AAR (see android/torrent-engine/build-aar.ps1).
# Requires Go + gomobile + ANDROID_HOME/ANDROID_NDK_HOME. Without this step the app still
# builds and runs: on-device torrents simply report as unavailable.
$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
& (Join-Path $repoRoot "android\torrent-engine\build-aar.ps1")
