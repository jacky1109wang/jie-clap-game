param(
    [Parameter(Mandatory = $true)]
    [string]$PfxPath,

    [Parameter(Mandatory = $true)]
    [string]$ExePath,

    [string]$TimestampUrl = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $PfxPath)) {
    throw "找不到证书文件：$PfxPath"
}
if (-not (Test-Path -LiteralPath $ExePath)) {
    throw "找不到 EXE：$ExePath"
}

$password = Read-Host "请输入 PFX 证书密码" -AsSecureString
$certificate = Import-PfxCertificate `
    -FilePath (Resolve-Path -LiteralPath $PfxPath).Path `
    -CertStoreLocation "Cert:\CurrentUser\My" `
    -Password $password

try {
    $signature = Set-AuthenticodeSignature `
        -FilePath (Resolve-Path -LiteralPath $ExePath).Path `
        -Certificate $certificate `
        -HashAlgorithm SHA256 `
        -TimestampServer $TimestampUrl

    $signature | Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate

    if ($signature.Status -ne "Valid") {
        throw "签名未通过验证：$($signature.StatusMessage)"
    }
}
finally {
    Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($certificate.Thumbprint)" -Force -ErrorAction SilentlyContinue
}
