# Check the final signed setup UI in memory. Never display it, start an
# installation, or change a certificate store. Run in Windows PowerShell 5.1.
$ErrorActionPreference = 'Stop'
$setup = (Resolve-Path -LiteralPath '.\Share\Installer\Gracebound-Setup-1.0.1-Windows-x64.exe').Path
$note = Get-Content -LiteralPath '.\Share\Gracebound-Setup-1.0.1-SEND-SEPARATELY.txt' -Raw
if (!$note.Contains((Get-FileHash -LiteralPath $setup).Hash)) {throw 'Installer hash mismatch'}
$expectedSigner = '3F6A355022A7D48B5BEDFEC951C36CCDB08EEFFF'
$expectedFingerprint = '5F4045E6483607437B5D89F9163064305A0CED9E2D7326121B639421F3526B66'
if (!$note.Contains($expectedSigner) -or !$note.Contains($expectedFingerprint)) {throw 'Certificate in note differs'}
$signature = Get-AuthenticodeSignature -LiteralPath $setup
if (!$signature.TimeStamperCertificate -or $signature.SignerCertificate.Thumbprint -ne $expectedSigner -or
    $signature.Status -notin @('Valid', 'NotTrusted', 'UnknownError')) {throw 'Check Authenticode signature and timestamp'}
$cert = [Security.Cryptography.X509Certificates.X509Certificate2]::new([Security.Cryptography.X509Certificates.X509Certificate]::CreateFromSignedFile($setup))
$hash = [Security.Cryptography.SHA256]::Create()
try {
    if ($cert.Thumbprint -ne $expectedSigner -or [BitConverter]::ToString($hash.ComputeHash($cert.RawData)).Replace('-','') -ne $expectedFingerprint) {throw 'Wrong signing certificate'}
} finally { $hash.Dispose(); $cert.Dispose() }
Add-Type -AssemblyName PresentationFramework
$asm = [Reflection.Assembly]::LoadFrom($setup)
if ($asm.EntryPoint.DeclaringType.FullName -ne 'GraceboundSetup.Program' -or $asm.GetType('GraceboundSetup.SetupTests')) {throw 'Not a release build'}
if ($null -eq [System.Windows.Application]::ResourceAssembly) { [System.Windows.Application]::ResourceAssembly = $asm }
$app = [System.Windows.Application]::new()
$service = [Activator]::CreateInstance($asm.GetType('GraceboundSetup.WindowsSetup'),$true)
$flags = [Reflection.BindingFlags]'NonPublic,Instance'
$window = [Activator]::CreateInstance($asm.GetType('GraceboundSetup.MainWindow'),$flags,$null,@($service),$null)
try {
    $trust = $service.ReadTrust().ToString()
    $opt = $window.FindName('TrustOptIn')
    if (!$opt -or $opt.IsChecked -or ($opt.Visibility -eq 'Visible') -ne ($trust -eq 'Optional')) {throw 'Incorrect trust default'}
    $button = if ($service.Installed) {'Repair Gracebound'} else {'Install Gracebound'}
    if ($window.FindName('Primary').Content -ne $button) {throw 'Unexpected button'}
    if ($window.FindName('CertHash').Text -ne $expectedFingerprint -or $window.FindName('Thumbprint').Text -ne $expectedSigner) {throw 'UI fingerprint mismatch'}
    if ($window.FindName('Folder').Text -ne (Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Gracebound')) {throw 'Wrong installation location'}
    Write-Output "PASS - released Windows setup, primary button $button, trust $trust, opt-in unchecked, fingerprints match"
} finally { $window.Close(); $app.Shutdown() }

