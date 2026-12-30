# Run from the repository root. Signing is a separate owner action after
# each phase, so no build step requests or installs a private key.
#Requires -Version 7.4
param([Parameter(Mandatory)][ValidateSet('Package','Bundle')][string]$Phase)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if ((Get-Location).Path -ne $root) { throw 'Run this from the project directory.' }
$msi = Join-Path $root '.work\setup\Gracebound.msi'
$app = Join-Path $root 'Share\Signed\Gracebound-1.0.1-Windows-x64-signed.exe'
$cert = Join-Path $root 'Share\Signed\Gracebound-Friends.cer'
function Assert-GraceboundSigner([string]$Path) {
    $signature = Get-AuthenticodeSignature -LiteralPath $Path
    if ($signature.SignerCertificate.Thumbprint -ne '3F6A355022A7D48B5BEDFEC951C36CCDB08EEFFF' -or
        !$signature.TimeStamperCertificate -or $signature.Status -notin @('Valid','UnknownError','NotTrusted')) {
        throw "Expected the Gracebound signature and timestamp on $Path."
    }
}
if ((Get-FileHash -LiteralPath $app).Hash -ne '04E77773B80E04B5D3D471B58A0B358C4CC374E208E389DAA73735C609FE2D01') {throw 'Unexpected Gracebound release'}
if ((Get-FileHash -LiteralPath $cert).Hash -ne '5F4045E6483607437B5D89F9163064305A0CED9E2D7326121B639421F3526B66') {throw 'Unexpected public certificate'}
Assert-GraceboundSigner $app
if ($Phase -eq 'Package') {
    if (Test-Path -LiteralPath $msi) { throw 'Use a clean staging folder to rebuild the MSI.' }
    [void][IO.Directory]::CreateDirectory((Split-Path -Parent $msi))
    & .\.work\wix\wix.exe build -arch x64 installer\Gracebound.wxs -o $msi
    if ($LASTEXITCODE -ne 0) {throw 'WiX build failed'}
    Get-FileHash -LiteralPath $msi | Format-List
    return
}
Assert-GraceboundSigner $msi
$digest = (Get-FileHash -LiteralPath $msi -Algorithm SHA256).Hash
Set-Content -LiteralPath '.work\setup\Pins.g.cs' -Encoding ascii -Value ('namespace GraceboundSetup { internal static class Pins { internal const string PackageSha256 = "' + $digest + '"; } }')
dotnet restore installer\Setup.csproj --source .work\setup -v:q
if ($LASTEXITCODE -ne 0) {throw 'Restore failed'}
dotnet build installer\Setup.csproj --no-restore -c Release -p:SetupTests=false -t:Rebuild -o .work\setup-build -v:q
if ($LASTEXITCODE -ne 0) {throw 'Setup build failed'}
Get-FileHash -LiteralPath .work\setup-build\Gracebound-Setup.exe -Algorithm SHA256 | Format-List Hash,Path

