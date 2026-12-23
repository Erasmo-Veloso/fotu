param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("face-index", "face-search")]
  [string]$Mode
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$environmentFile = Join-Path $root ".env.local"
if (-not (Test-Path -LiteralPath $environmentFile)) { throw "Falta .env.local." }
foreach ($line in Get-Content -LiteralPath $environmentFile) {
  if ($line -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], "Process")
  }
}
$env:FOTU_WORKER_MODE = $Mode
$env:FOTU_FACE_SEARCH_HOST = "127.0.0.1"
& uv run --locked --extra production --directory (Join-Path $root "worker") python -m fotu_worker
exit $LASTEXITCODE
