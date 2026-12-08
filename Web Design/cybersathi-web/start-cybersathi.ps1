param([switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$projectDir = $PSScriptRoot
$backendDir = Join-Path $projectDir 'backend'
$frontendDir = Join-Path $projectDir 'frontend'
$python = Join-Path $backendDir '.venv\Scripts\python.exe'
$vite = Join-Path $frontendDir 'node_modules\vite\bin\vite.js'
$backendUrl = 'http://127.0.0.1:8000/api/health'
$websiteUrl = 'http://127.0.0.1:3000/'

function Test-Backend {
    try {
        $result = Invoke-RestMethod -Uri $backendUrl -TimeoutSec 2
        return $result.status -eq 'ok' -and $result.service -eq 'cybersathi-backend'
    } catch { return $false }
}

function Test-Frontend {
    try {
        $result = Invoke-WebRequest -UseBasicParsing -Uri $websiteUrl -TimeoutSec 2
        return $result.StatusCode -eq 200 -and $result.Content -match '<title>CyberSathi</title>'
    } catch { return $false }
}

function Test-PortInUse([int]$port) {
    return $null -ne (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-ForService([scriptblock]$check, [string]$name) {
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        if (& $check) { return }
        Start-Sleep -Milliseconds 750
    }
    throw "$name did not start. Check the project installation and try again."
}

try {
    if (-not (Test-Backend)) {
        if (Test-PortInUse 8000) { throw 'Port 8000 is already in use by another service.' }
        if (-not (Test-Path -LiteralPath $python)) { throw 'Backend Python environment is missing.' }
        Write-Host 'Starting CyberSathi backend...'
        Start-Process -FilePath $python -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000') -WorkingDirectory $backendDir -WindowStyle Hidden | Out-Null
        Wait-ForService ${function:Test-Backend} 'Backend'
    }

    if (-not (Test-Frontend)) {
        if (Test-PortInUse 3000) { throw 'Port 3000 is already in use by another service.' }
        if (-not (Test-Path -LiteralPath $vite)) { throw 'Frontend dependencies are missing.' }
        $node = Get-Command node.exe -ErrorAction Stop
        Write-Host 'Starting CyberSathi website...'
        Start-Process -FilePath $node.Source -ArgumentList @("`"$vite`"", '--host', '127.0.0.1', '--port', '3000', '--strictPort') -WorkingDirectory $frontendDir -WindowStyle Hidden | Out-Null
        Wait-ForService ${function:Test-Frontend} 'Website'
    }

    Write-Host "CyberSathi is ready: $websiteUrl"
    if (-not $NoBrowser) { Start-Process $websiteUrl }
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
