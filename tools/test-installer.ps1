# Run from 64-bit Windows PowerShell 5.1. Accepts only the previously
# inspected, redirected test MSI. Never installs the production MSI.
param([Parameter(Mandatory)][ValidatePattern('^[0-9A-F]{64}$')][string]$ExpectedSha256)
$ErrorActionPreference = 'Stop'
$fixture = (Resolve-Path -LiteralPath '.work\setup\fixture.msi').Path
if ((Get-FileHash -LiteralPath $fixture -Algorithm SHA256).Hash -ne $ExpectedSha256) {throw 'MSI hash mismatch'}
$wxs = [xml](Get-Content .work\setup\fixture.wxs -Raw)
$code = $wxs.Wix.Package.ProductCode
if ($code -eq '{211300E8-6B98-4FFF-ACBE-E679AE0D3083}' -or $code -notmatch '^\{[0-9A-F-]{36}\}$') { throw 'Unexpected product' }
$label = 'Gracebound-SetupCheck-' + $code.Trim('{}')
$location = Join-Path $env:LOCALAPPDATA $label
$key = 'HKCU:\Software\' + $label
if ($wxs.Wix.Package.StandardDirectory.Directory.Name -ne $label -or (Test-Path -LiteralPath $location) -or (Test-Path -LiteralPath $key)) {throw 'Not a fresh isolated test directory'}
$engine = New-Object -ComObject WindowsInstaller.Installer
if ($engine.ProductState($code) -eq 5) {throw 'Test product already present'}
$exe = Join-Path $location 'Gracebound\Gracebound.exe'
$desktop = Join-Path $location 'DesktopFolder\Gracebound.lnk'
$menu = Join-Path $location 'ProgramMenuFolder\Gracebound.lnk'
$asm = [Reflection.Assembly]::LoadFrom((Resolve-Path -LiteralPath '.work\setup-test-build\Gracebound-Setup-Tests.exe').Path)
$method = $asm.GetType('GraceboundSetup.WindowsSetup').GetMethod('InstallMsi',[Reflection.BindingFlags]'Static, NonPublic')
if (!$method) { throw 'Missing MSI integration method' }
try {
    # Match the real installer's read lock during the integrity check.
    $reader = [IO.File]::OpenRead($fixture)
    try { $method.Invoke($null, @($fixture, $false)) } finally { $reader.Dispose() }
    if ($engine.ProductState($code) -ne 5) {throw 'Test product did not register'}
    Write-Output 'PASS - Windows Installer registered the isolated per-user product'
    if ((Get-FileHash -LiteralPath $exe).Hash -ne '04E77773B80E04B5D3D471B58A0B358C4CC374E208E389DAA73735C609FE2D01') {throw 'Installed payload differs'}
    $shell = New-Object -ComObject WScript.Shell
    foreach ($link in @($desktop,$menu)) {
        if (!(Test-Path -LiteralPath $link -PathType Leaf)) {throw 'Missing shortcut'}
        $data = $shell.CreateShortcut($link)
        if ($data.TargetPath -ne $exe -or $data.WorkingDirectory.TrimEnd('\') -ne (Split-Path -Parent $exe)) {throw 'Shortcut target or working directory mismatch'}
    }
    Write-Output 'PASS - installed EXE, desktop and Start menu shortcut targets and working directories'
    # Use copies of the actual shortcuts with the in-app hidden, empty-profile
    # test switch. Keep test output in the project, away from player data.
    foreach ($link in @($desktop, $menu)) {
        $source = Split-Path (Split-Path $link -Parent) -Leaf
        $testDir = Join-Path (Get-Location).Path ('.work\link-check-' + $source)
        New-Item -ItemType Directory -Force -Path $testDir | Out-Null
        $copy = Join-Path $testDir 'Gracebound.lnk'
        Copy-Item -LiteralPath $link -Destination $copy -Force
        $shortcut = $shell.CreateShortcut($copy)
        $shortcut.Arguments = '--self-test --empty-profile'
        $shortcut.WorkingDirectory = $testDir
        $shortcut.Save()
        $mark = [DateTime]::UtcNow.AddSeconds(-2)
        $window = Start-Process -FilePath $copy -WorkingDirectory $testDir -WindowStyle Hidden -PassThru -Wait
        $report = Join-Path $testDir '.work\empty-test\result.txt'
        if ((Get-Item -LiteralPath $report).LastWriteTimeUtc -lt $mark) {throw 'Old shortcut test report'}
        $snapshot = Get-Content -LiteralPath $report -Raw | ConvertFrom-Json
        if ($snapshot.report.characters -ne 0 -or $snapshot.report.version -ne '1.0.1') {throw 'Incorrect shortcut test result'}
        Write-Output "PASS - $source shortcut opened installed Gracebound in isolated first-run mode"
    }
    if ((Resolve-Path -LiteralPath $desktop).Path -ne "$location\DesktopFolder\Gracebound.lnk") {throw 'Unexpected QA shortcut path'}
    Remove-Item -LiteralPath $desktop
    $reader = [IO.File]::OpenRead($fixture)
    try { $method.Invoke($null, @($fixture, $true)) } finally { $reader.Dispose() }
    if (!(Test-Path -LiteralPath $desktop -PathType Leaf) -or $shell.CreateShortcut($desktop).TargetPath -ne $exe) {throw 'Repair failed'}
    Write-Output 'PASS - repair restored the removed test shortcut'
} finally {
    if ($engine.ProductState($code) -eq 5) {
        $uninstall = Start-Process -FilePath (Join-Path $env:WINDIR 'System32\msiexec.exe') -ArgumentList @('/x',$code,'/qn','/norestart') -WindowStyle Hidden -PassThru -Wait
        if ($uninstall.ExitCode -ne 0) {throw "Test cleanup error $($uninstall.ExitCode)"}
    }
}
if ((Test-Path -LiteralPath $exe) -or (Test-Path -LiteralPath $desktop) -or (Test-Path -LiteralPath $menu) -or (Test-Path -LiteralPath $key) -or $engine.ProductState($code) -eq 5) {throw 'Isolated product was not fully removed'}
Write-Output 'PASS - uninstall removed test app, shortcuts and registration'

