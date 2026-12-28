param(
    [string]$VpsHost = "38.101.58.186",
    [int]$VpsPort = 20109,
    [string]$VpsUser = "root",
    [string]$RemoteDb = "/opt/proyek-data-science/instance/monitor_v72.db",
    [switch]$IncludeUploads
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$PyExe = Join-Path $RepoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $PyExe)) { $PyExe = "python" }

$ScriptPy = Join-Path $PSScriptRoot "sync_db_from_vps.py"
$PyArgs = @($ScriptPy, "--host", $VpsHost, "--port", "$VpsPort", "--user", $VpsUser, "--remote-db", $RemoteDb)
if ($IncludeUploads) { $PyArgs += "--include-uploads" }

& $PyExe @PyArgs
exit $LASTEXITCODE
