# Produce a disposable copy of the WiX definition. Every identity and destination
# is isolated from the real app, desktop, Start menu and registry keys.
$ErrorActionPreference = 'Stop'
$base = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if ((Get-Location).Path -ne $base) { throw 'Run this from the project directory.' }
$xml = [xml](Get-Content -LiteralPath 'installer\Gracebound.wxs' -Raw)
$package = $xml.Wix.Package
$package.ProductCode = [guid]::NewGuid().ToString('B').ToUpperInvariant()
$package.UpgradeCode = [guid]::NewGuid().ToString('B').ToUpperInvariant()
$package.Name = 'Gracebound temporary QA ' + $package.ProductCode.Trim('{}')
$id = 'Gracebound-SetupCheck-' + $package.ProductCode.Trim('{}')
$local = $package.StandardDirectory | Where-Object {$_.Id -eq 'LocalAppDataFolder'}
$app = $local.Directory
$app.Name = $id
foreach ($where in @('DesktopFolder','ProgramMenuFolder')) {
    $old = $package.StandardDirectory | Where-Object { $_.Id -eq $where }
    $newDir = $xml.CreateElement('Directory', $xml.DocumentElement.NamespaceURI)
    $newDir.SetAttribute('Id', 'QA' + $where)
    $newDir.SetAttribute('Name', $where)
    [void]$newDir.AppendChild($old.Component)
    $remove = $xml.CreateElement('RemoveFolder', $xml.DocumentElement.NamespaceURI)
    $remove.SetAttribute('Id','Clean' + $where)
    $remove.SetAttribute('On','uninstall')
    [void]$newDir.Component.AppendChild($remove)
    [void]$app.AppendChild($newDir)
    [void]$package.RemoveChild($old)
}
foreach ($row in $xml.SelectNodes('//*[local-name()="Component"]')) {
    $row.Guid = [guid]::NewGuid().ToString('B').ToUpperInvariant()
    $row.RegistryValue.Key = 'Software\' + $id
}
$clean = $xml.CreateElement('RemoveFolder', $xml.DocumentElement.NamespaceURI)
$clean.SetAttribute('Id','CleanTestFolder')
$clean.SetAttribute('Directory','UserPrograms')
$clean.SetAttribute('On','uninstall')
[void]$xml.SelectSingleNode('//*[@Id="AppFiles"]').AppendChild($clean)
$xml.Save((Join-Path $base '.work\setup\fixture.wxs'))
& .\.work\wix\wix.exe build -arch x64 .work\setup\fixture.wxs -o .work\setup\fixture.msi
if ($LASTEXITCODE -ne 0) {throw 'Failed to produce isolated MSI'}
Get-FileHash -LiteralPath .work\setup\fixture.msi -Algorithm SHA256 | Format-List Hash

