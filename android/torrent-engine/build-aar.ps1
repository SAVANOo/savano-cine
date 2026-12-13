# Builds the optional Go torrent engine AAR for Android.
# Requires: Go (>=1.22), gomobile (`go install golang.org/x/mobile/cmd/gomobile@latest`),
# ANDROID_HOME and ANDROID_NDK_HOME set. Output: android/app/libs/torrentengine.aar
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$libs = Join-Path $here "..\app\libs"
New-Item -ItemType Directory -Force -Path $libs | Out-Null
Push-Location $here
try {
    $env:GOFLAGS = "-ldflags=-checklinkname=0"  # gomobile + Go >= 1.25 (anet/net.zoneCache)
    & gomobile bind -target=android/arm64,android/amd64 -androidapi 24 -javapkg com.savanocine.torrent -o (Join-Path $libs "torrentengine.aar") ./engine
    if ($LASTEXITCODE -ne 0) { throw "gomobile bind falhou" }
    Write-Host "AAR gerado em $libs" -ForegroundColor Green

    # gomobile's libgojni.so links against libc++_shared.so: copy it from the NDK per ABI.
    $ndkRoot = if ($env:ANDROID_NDK_HOME) { $env:ANDROID_NDK_HOME } else { throw "ANDROID_NDK_HOME não definido" }
    $sysroot = Join-Path $ndkRoot "toolchains\llvm\prebuilt\windows-x86_64\sysroot\usr\lib"
    $jniLibs = Join-Path $here "..\app\src\main\jniLibs"
    foreach ($entry in @(@("aarch64-linux-android", "arm64-v8a"), @("x86_64-linux-android", "x86_64"))) {
        $source = Join-Path $sysroot (Join-Path $entry[0] "libc++_shared.so")
        $dest = Join-Path $jniLibs $entry[1]
        New-Item -ItemType Directory -Force -Path $dest | Out-Null
        Copy-Item $source (Join-Path $dest "libc++_shared.so") -Force
    }
    Write-Host "libc++_shared.so copiada para app/src/main/jniLibs (arm64-v8a, x86_64)" -ForegroundColor Green
} finally {
    Pop-Location
}
