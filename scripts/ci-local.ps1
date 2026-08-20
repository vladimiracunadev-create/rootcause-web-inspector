# Replica local del job `quality` de ci.yml.
# Uso: .\scripts\ci-local.ps1  (desde la raiz del repo)
$ErrorActionPreference = 'Stop'

Write-Host '-- node --version -----------------------------------' -ForegroundColor Cyan
node --version
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '-- sintaxis y estilo (check-syntax.mjs) -------------' -ForegroundColor Cyan
node scripts/check-syntax.mjs
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '-- solo local (check-local-only.mjs) ----------------' -ForegroundColor Cyan
node scripts/check-local-only.mjs
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '-- privacidad de Browser Guard ----------------------' -ForegroundColor Cyan
node scripts/check-page-guard-privacy.mjs
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '-- motor de Browser Guard sincronizado --------------' -ForegroundColor Cyan
node scripts/sync-page-guard.mjs --check
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '-- tests (node --test) ------------------------------' -ForegroundColor Cyan
node --test
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '-- humo: evaluar el snapshot de demostracion --------' -ForegroundColor Cyan
node server/cli.js --check
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host 'CI local: TODO VERDE' -ForegroundColor Green
