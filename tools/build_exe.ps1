param(
    [string]$PfxPath = "",
    [string]$TimestampUrl = "http://timestamp.digicert.com",
    [string]$HtmlPath = "dist\jie-standalone.html",
    [string]$OutputName = "JieClapDuel-unsigned.exe",
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$python = (Get-Command python).Source
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path -LiteralPath $csc)) {
    throw "Cannot find .NET Framework C# compiler: $csc"
}

Push-Location $root
try {
    if (-not $SkipBuild) {
        & $python "tools\build_standalone.py"
        if ($LASTEXITCODE -ne 0) { throw "Standalone HTML build failed" }
    }

    New-Item -ItemType Directory -Force -Path "build\unsigned" | Out-Null
    $outExe = Join-Path $root "build\unsigned\$OutputName"
    $htmlFull = Join-Path $root $HtmlPath
    if (-not (Test-Path -LiteralPath $htmlFull)) { throw "Cannot find HTML: $htmlFull" }

    & $csc /nologo /target:winexe /optimize+ `
        "/out:$outExe" `
        "/win32icon:build\JieClapDuel.ico" `
        "/win32manifest:build\launcher.manifest" `
        "/resource:$htmlFull,JieClapDuel.Standalone.html" `
        /r:System.Windows.Forms.dll `
        "tools\launcher.cs"

    if ($LASTEXITCODE -ne 0) { throw "EXE compile failed" }
    Write-Host "Built unsigned EXE: $outExe"

    if ($PfxPath) {
        & (Join-Path $PSScriptRoot "sign-exe.ps1") `
            -PfxPath $PfxPath `
            -ExePath $outExe `
            -TimestampUrl $TimestampUrl
    }
}
finally {
    Pop-Location
}
