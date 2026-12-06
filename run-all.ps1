$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RpcUrl = 'http://127.0.0.1:8545'
$NodeJob = $null
$WebProcess = $null

function Cleanup {
    if ($WebProcess -and -not $WebProcess.HasExited) {
        try {
            Stop-Process -Id $WebProcess.Id -Force -ErrorAction SilentlyContinue
        } catch {
        }
    }

    if ($NodeJob) {
        try {
            Stop-Job -Job $NodeJob -ErrorAction SilentlyContinue | Out-Null
        } catch {
        }

        try {
            Remove-Job -Job $NodeJob -Force -ErrorAction SilentlyContinue | Out-Null
        } catch {
        }
    }
}

try {
    Write-Host '[dev] Starting Hardhat node on http://127.0.0.1:8545'
    $NodeJob = Start-Job -ScriptBlock {
        param($ContractsDir)
        Set-Location $ContractsDir
        npm run node
    } -ArgumentList (Join-Path $RootDir 'contracts')

    Write-Host '[dev] Waiting for RPC eth_chainId (timeout: 60s)'
    $rpcReady = $false
    $lastResponse = $null

    for ($i = 1; $i -le 60; $i++) {
        try {
            $body = '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}'
            $lastResponse = Invoke-RestMethod -Uri $RpcUrl -Method Post -ContentType 'application/json' -Body $body
            if ($lastResponse.result -eq '0x7a69') {
                $rpcReady = $true
                break
            }
        } catch {
            $lastResponse = $null
        }

        Start-Sleep -Seconds 1
    }

    if (-not $rpcReady) {
        Write-Error '[dev] ERROR: Hardhat RPC did not answer eth_chainId=0x7a69 within 60 seconds.'
        if ($lastResponse) {
            Write-Host ('[dev] Last RPC response: ' + ($lastResponse | ConvertTo-Json -Compress))
        } else {
            Write-Host '[dev] Last RPC response: <empty>'
        }
        exit 1
    }

    Write-Host '[dev] RPC is ready'

    Write-Host '[dev] Deploying contracts'
    Push-Location (Join-Path $RootDir 'contracts')
    try {
        npm run deploy:local
    } finally {
        Pop-Location
    }

    Write-Host '[dev] Seeding demo elections'
    Push-Location (Join-Path $RootDir 'contracts')
    try {
        npm run seed:local
    } finally {
        Pop-Location
    }

    Write-Host '[dev] Starting frontend at http://localhost:3000'
    $WebProcess = Start-Process -FilePath 'npm.cmd' -ArgumentList 'run','dev' -WorkingDirectory (Join-Path $RootDir 'frontend') -PassThru

    Wait-Process -Id $WebProcess.Id
    exit $WebProcess.ExitCode
}
finally {
    Cleanup
}
