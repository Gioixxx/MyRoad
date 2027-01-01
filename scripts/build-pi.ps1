<#
.SYNOPSIS
  Prepara l'immagine per il Raspberry Pi (myroad.gioix.dev): export statico Next.js ->
  immagine nginx arm64 -> dist/myroad-<tag>-arm64.tar, da copiare sul Pi.

.DESCRIPTION
  Il tag si cambia in deploy/docker-compose.yml, unica fonte: lo script lo legge da li'.
  Richiede Docker Desktop acceso. Non tocca il Pi: i passi successivi sono nel README.
#>

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$distDir = Join-Path $repoRoot "dist"

$compose = Get-Content (Join-Path $repoRoot "deploy\docker-compose.yml") -Raw
if ($compose -notmatch '(?m)^\s+image: (myroad:(\S+))') { throw "Immagine myroad non trovata in deploy/docker-compose.yml" }
$image = $Matches[1]
$tarPath = Join-Path $distDir "myroad-$($Matches[2])-arm64.tar"

Push-Location $repoRoot
try {
    Write-Host "==> npm run build (export statico Next.js)" -ForegroundColor Cyan
    # Con GITHUB_PAGES attivo i file punterebbero a /MyRoad/, che sul Pi non esiste.
    $env:GITHUB_PAGES = $null
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build fallito (exit $LASTEXITCODE)" }

    Write-Host "==> Immagine $image (linux/arm64)" -ForegroundColor Cyan
    docker buildx build --platform linux/arm64 --provenance=false -t $image --load .
    if ($LASTEXITCODE -ne 0) { throw "docker build fallito (exit $LASTEXITCODE)" }

    New-Item -ItemType Directory -Force -Path $distDir | Out-Null
    docker save -o $tarPath $image
    if ($LASTEXITCODE -ne 0) { throw "docker save fallito (exit $LASTEXITCODE)" }
} finally {
    Pop-Location
}

Get-FileHash $tarPath | Format-List Hash, Path
