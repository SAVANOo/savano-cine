param(
  [string]$VersionName = "2.5.1",
  [int]$VersionCode = 20501,
  [string]$Abi = "arm64-v8a",
  [switch]$SkipBuild,
  [switch]$SmokeTest,
  [switch]$SkipSmokeTest,
  [string]$AvdName = "",
  [switch]$PublishGitHub,
  [string]$StoreRepoPath = "",
  [string]$GradleBin = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$AndroidDir = Join-Path $RepoRoot "android"

if (-not $GradleBin) {
  $candidate = Get-ChildItem "$env:USERPROFILE\.gradle\wrapper\dists\gradle-*\*\gradle-*\bin\gradle.bat" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending |
    Select-Object -First 1
  if ($candidate) {
    $GradleBin = $candidate.FullName
  } else {
    $GradleBin = "gradle"
  }
}
$ReleaseDir = Join-Path $AndroidDir "release"
$Tag = "v$VersionName"
$ApkName = "savano-cine-$Tag-$Abi.apk"
$DestApk = Join-Path $ReleaseDir $ApkName
$ManifestPath = Join-Path $ReleaseDir "release-manifest.json"

if (-not $SkipBuild) {
  if (-not (Test-Path $GradleBin) -and -not (Get-Command $GradleBin -ErrorAction SilentlyContinue)) {
    throw "Gradle não encontrado. Instale o Gradle ou passe -GradleBin <caminho>."
  }
  Write-Host "Compilando APK Release ($VersionName / code $VersionCode)..." -ForegroundColor Cyan
  $env:JAVA_TOOL_OPTIONS = "-Dfile.encoding=UTF-8"
  Push-Location $AndroidDir
  try {
    & $GradleBin :app:assembleRelease --no-daemon
    if ($LASTEXITCODE -ne 0) { throw "Falha no :app:assembleRelease" }
  } finally {
    Pop-Location
  }
}

$SignedApk = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $SignedApk)) {
  throw "APK assinado não encontrado em $SignedApk. Verifique android/keystore.properties (UTF-8 sem BOM)."
}

New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null
Copy-Item $SignedApk $DestApk -Force

$Sha256 = (Get-FileHash $DestApk -Algorithm SHA256).Hash.ToLower()
$SizeBytes = (Get-Item $DestApk).Length
$SignerSha256 = ""

$apksignerCmd = Get-Command apksigner -ErrorAction SilentlyContinue
$sdkRoot = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "Android\Sdk" } else { "" }
if (-not $apksignerCmd -and $sdkRoot -and (Test-Path $sdkRoot)) {
  $foundSigner = Get-ChildItem (Join-Path $sdkRoot "build-tools") -Recurse -Filter "apksigner.bat" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
  if ($foundSigner) { $apksignerCmd = $foundSigner.FullName }
}
if ($apksignerCmd) {
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $verifyOut = & $apksignerCmd verify --verbose --print-certs $DestApk 2>&1 | Out-String
  $verifyExit = $LASTEXITCODE
  $ErrorActionPreference = $prevEap
  if ($verifyExit -ne 0) { throw "Falha na verificação criptográfica (apksigner): $verifyOut" }
  if ($verifyOut -match '(?:Signer #1|V[23] Signer:?|Signer)\s+certificate SHA-256 digest:\s*([a-fA-F0-9]{64})') {
    $SignerSha256 = $Matches[1].ToLower()
  }
}

$ReleaseBaseUrl = "https://github.com/SAVANOo/savano-cine/releases/download/$Tag"

$Manifest = [ordered]@{
  packageId   = "com.savanocine.app"
  name        = "Savano Cine"
  tagline     = "Streaming local e catálogo pessoal"
  versionName = $VersionName
  versionCode = $VersionCode
  abi         = $Abi
  apkFileName = $ApkName
  apkUrl      = "$ReleaseBaseUrl/$ApkName"
  sizeBytes   = $SizeBytes
  sha256      = $Sha256
  iconUrl     = "https://raw.githubusercontent.com/SAVANOo/savano-cine/main/public/icon-512.png"
  minSdk      = 24
  targetSdk   = 35
  releasedAt  = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  changelog   = @(
    "Ciclo 7 sem PC: modo local endurecido (127.0.0.1 + token), perfis com senha real (PBKDF2) e progresso no aparelho",
    "Roteiro de 6 passos com checkpoints, chaves TMDB/OpenSubtitles in-app e Diagnostico com exportacao",
    "Home com hero online quando nao ha acervo local, badge Sem fonte e cache de capas em disco",
    "Passo Tunel e PIN: explica o CINE_ACCESS_PIN e permite definir/desativar com confirmacao de risco",
    "Streams HTTP/HLS e legendas via proxy local, porta 4174-4178 propagada ao player nativo e CI Android"
  )
}
if ($SignerSha256) { $Manifest.signerSha256 = $SignerSha256 }

[System.IO.File]::WriteAllText(
  $ManifestPath,
  ($Manifest | ConvertTo-Json -Depth 4),
  [System.Text.UTF8Encoding]::new($false)
)

Write-Host "Manifesto gerado em: $ManifestPath" -ForegroundColor Green
Write-Host "APK: $DestApk ($SizeBytes bytes | SHA-256: $Sha256)" -ForegroundColor Green

$shouldRunSmoke = $SmokeTest -or ($PublishGitHub -and -not $SkipSmokeTest)
if ($shouldRunSmoke) {
  $adbCmd = (Get-Command adb -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1)
  if (-not $adbCmd -and $sdkRoot) {
    $candidateAdb = Join-Path $sdkRoot "platform-tools\adb.exe"
    if (Test-Path $candidateAdb) { $adbCmd = $candidateAdb }
  }
  if (-not $adbCmd) { throw "adb não encontrado para executar o smoke test (Rule 1.7)." }

  $startedEmulator = $false
  $targetSerial = ""
  function Get-ConnectedAndroidSerial([string]$AdbPath) {
    $lines = & $AdbPath devices 2>$null
    foreach ($line in $lines) {
      if ($line -match '^(\S+)\s+device$') { return $Matches[1] }
    }
    return ""
  }

  & $adbCmd start-server | Out-Null
  $targetSerial = Get-ConnectedAndroidSerial $adbCmd
  if (-not $targetSerial) {
    $emulatorExe = if ($sdkRoot) { Join-Path $sdkRoot "emulator\emulator.exe" } else { "" }
    if (-not $emulatorExe -or -not (Test-Path $emulatorExe)) {
      throw "Nenhum aparelho conectado no adb e emulator.exe não encontrado para smoke test (Rule 1.7)."
    }
    $avdToBoot = $AvdName
    if (-not $avdToBoot) {
      $avdList = & $emulatorExe -list-avds 2>$null | Where-Object { $_.Trim() -ne "" }
      $avdToBoot = $avdList | Select-Object -First 1
    }
    if (-not $avdToBoot) { throw "Nenhum AVD configurado no Android Emulator para executar smoke test." }

    Write-Host "Nenhum device conectado. Subindo emulador '$avdToBoot' em modo headless..." -ForegroundColor Cyan
    $emuProc = Start-Process -FilePath $emulatorExe -ArgumentList @("-avd", $avdToBoot, "-no-window", "-no-audio", "-no-boot-anim") -PassThru
    $startedEmulator = $true

    $deadline = (Get-Date).AddSeconds(180)
    while ((Get-Date) -lt $deadline) {
      if ($emuProc.HasExited) { throw "Emulador '$avdToBoot' encerrou inesperadamente durante o boot." }
      $targetSerial = Get-ConnectedAndroidSerial $adbCmd
      if ($targetSerial) {
        $bootCompleted = (& $adbCmd -s $targetSerial shell getprop sys.boot_completed 2>$null | Out-String).Trim()
        if ($bootCompleted -eq "1") { break }
      }
      Start-Sleep -Seconds 3
    }
    if (-not $targetSerial) { throw "Timeout aguardando boot do emulador '$avdToBoot'." }
    $bootCompleted = (& $adbCmd -s $targetSerial shell getprop sys.boot_completed 2>$null | Out-String).Trim()
    if ($bootCompleted -ne "1") { throw "Emulador '$avdToBoot' não concluiu o boot dentro de 180s." }
  }

  try {
    Write-Host "Executando smoke test (Rule 1.7) em '$targetSerial'..." -ForegroundColor Cyan
    & $adbCmd -s $targetSerial install -r $DestApk
    if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar APK de release via adb install." }

    & $adbCmd -s $targetSerial logcat -c
    & $adbCmd -s $targetSerial shell am start -W -n "com.savanocine.app/.ConnectActivity"
    if ($LASTEXITCODE -ne 0) { throw "Falha ao iniciar com.savanocine.app/.ConnectActivity." }

    Start-Sleep -Seconds 5
    $logOut = (& $adbCmd -s $targetSerial logcat -d -s AndroidRuntime:E 2>&1 | Out-String)
    if ($logOut -match 'FATAL EXCEPTION|ExceptionInInitializerError') {
      throw "Crash detectado no smoke test do APK release:`n$logOut"
    }
    $appPid = (& $adbCmd -s $targetSerial shell pidof com.savanocine.app 2>$null | Out-String).Trim()
    if (-not $appPid) {
      throw "Processo com.savanocine.app não permaneceu ativo após abertura no smoke test."
    }
    Write-Host "Smoke test OK: com.savanocine.app ativo (PID $appPid) e sem crashes no logcat." -ForegroundColor Green
  } finally {
    if ($startedEmulator -and $targetSerial) {
      Write-Host "Encerrando emulador '$targetSerial'..." -ForegroundColor DarkGray
      & $adbCmd -s $targetSerial emu kill 2>$null | Out-Null
    }
  }
}

if ($PublishGitHub) {
  $gh = Get-Command gh -ErrorAction SilentlyContinue
  if (-not $gh -and (Test-Path "C:\Program Files\GitHub CLI\gh.exe")) {
    $env:Path += ";C:\Program Files\GitHub CLI"
    $gh = Get-Command gh -ErrorAction SilentlyContinue
  }
  if (-not $gh) {
    throw "GitHub CLI (gh) não encontrado. Instale com: winget install --id GitHub.cli -e"
  }
  $releaseExists = $false
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  & gh release view $Tag --repo SAVANOo/savano-cine 2>$null 1>$null
  $viewExit = $LASTEXITCODE
  $ErrorActionPreference = $prevEap
  if ($viewExit -eq 0) { $releaseExists = $true }

  if ($releaseExists) {
    Write-Host "Atualizando APK e manifesto na release $Tag via gh release upload --clobber..." -ForegroundColor Cyan
    & gh release upload $Tag $DestApk $ManifestPath --repo SAVANOo/savano-cine --clobber
  } else {
    Write-Host "Criando release $Tag no GitHub com APK e manifesto..." -ForegroundColor Cyan
    & gh release create $Tag $DestApk $ManifestPath --repo SAVANOo/savano-cine --title "Savano Cine $Tag" --notes "Release $Tag ($Abi) - SHA-256: $Sha256"
  }
  if ($LASTEXITCODE -ne 0) { throw "Falha ao publicar release no GitHub via gh" }
}

if ($StoreRepoPath) {
  $StoreAbs = (Resolve-Path $StoreRepoPath).Path
  $PublishScript = Join-Path $StoreAbs "scripts\publish-release.mjs"
  if (-not (Test-Path $PublishScript)) {
    throw "Script publish-release.mjs não encontrado em $PublishScript"
  }
  $BaseUrl = "https://github.com/SAVANOo/savano-cine/releases/download/$Tag"
  Write-Host "Atualizando catalog/catalog.json da Savano Store em $StoreAbs..." -ForegroundColor Cyan
  & node $PublishScript --manifest $ManifestPath --release-base-url $BaseUrl --apk $DestApk --catalog (Join-Path $StoreAbs "catalog\catalog.json")
  if ($LASTEXITCODE -ne 0) { throw "Falha ao atualizar catalog.json na Savano Store" }
}
