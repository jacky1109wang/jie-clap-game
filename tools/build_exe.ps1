param(
    [string]$PfxPath = "",
    [string]$TimestampUrl = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$python = (Get-Command python).Source
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path -LiteralPath $csc)) {
    throw "找不到 .NET Framework C# 编译器：$csc"
}

Push-Location $root
try {
    & $python "tools\build_standalone.py"
    if ($LASTEXITCODE -ne 0) { throw "单文件网页构建失败" }

    New-Item -ItemType Directory -Force -Path "build\unsigned" | Out-Null
    $outExe = Join-Path $root "build\unsigned\JieClapDuel-unsigned.exe"

    & $csc /nologo /target:winexe /optimize+ `
        "/out:$outExe" `
        "/win32icon:build\JieClapDuel.ico" `
        "/win32manifest:build\launcher.manifest" `
        "/resource:dist\jie-standalone.html,JieClapDuel.Standalone.html" `
        /r:System.Windows.Forms.dll `
        "tools\launcher.cs"

    if ($LASTEXITCODE -ne 0) { throw "EXE 编译失败" }
    Write-Host "已生成未签名 EXE：$outExe"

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
