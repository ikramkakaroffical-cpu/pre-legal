# Build and start Pre-Legal in Docker at http://localhost:8000.
# Run from anywhere: powershell -ExecutionPolicy Bypass -File scripts\start-windows.ps1
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not (Test-Path .env)) {
    Write-Host "Missing .env in the project root (it needs CLAUDE_API_KEY)." -ForegroundColor Red
    exit 1
}

# Docker is a separate program, so check its exit code instead of relying on PowerShell errors.
docker build -t pre-legal .
if ($LASTEXITCODE -ne 0) { exit 1 }

# Remove any old container (a fresh container also means a fresh database). It's fine if none exists.
docker rm -f pre-legal *> $null

docker run -d --name pre-legal --env-file .env -p 8000:8000 pre-legal | Out-Null
if ($LASTEXITCODE -ne 0) { exit 1 }

for ($i = 0; $i -lt 30; $i++) {
    try {
        Invoke-RestMethod -Uri http://localhost:8000/api/health -TimeoutSec 2 | Out-Null
        Write-Host "Pre-Legal is running at http://localhost:8000" -ForegroundColor Green
        exit 0
    } catch {
        Start-Sleep -Seconds 1
    }
}
Write-Host "Pre-Legal did not start within 30 seconds. See: docker logs pre-legal" -ForegroundColor Red
exit 1
