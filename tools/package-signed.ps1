# PowerShell 7.4+; packages an already-signed Windows x64 release.
# This script reads public information only and never installs a certificate.
#Requires -Version 7.4
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version,
    [switch]$Installer
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$share = Join-Path $root 'Share'
$dir = Join-Path $share 'Signed'
foreach ($folder in @($share, $dir)) {
    if ((Get-Item -LiteralPath $folder).Attributes -band [IO.FileAttributes]::ReparsePoint) {throw 'Unexpected linked directory'}
}
$stem = "Gracebound-$Version-Windows-x64-signed"
$exe = Join-Path $dir ($stem + '.exe')
if ($Installer) {
    $stem = "Gracebound-Setup-$Version-Windows-x64"
    $exe = Join-Path $root '.work\setup-build\Gracebound-Setup.exe'
}
$certificate = Join-Path $dir 'Gracebound-Friends.cer'
if (([version](Get-Item -LiteralPath $exe).VersionInfo.FileVersion).ToString(3) -ne $Version) { throw 'Version differs from file' }
$public = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($certificate)
if ($public.HasPrivateKey -or (Get-FileHash -Algorithm SHA256 -LiteralPath $certificate).Hash -ne '5F4045E6483607437B5D89F9163064305A0CED9E2D7326121B639421F3526B66') {throw 'Public key certificate hash mismatch'}
$stream = [System.IO.File]::OpenRead($exe)
$pe = [System.Reflection.PortableExecutable.PEReader]::new($stream)
try {
    $offset = $pe.PEHeaders.PEHeaderStartOffset
    $table = $pe.PEHeaders.PEHeader.CertificateTableDirectory
    if ($pe.PEHeaders.PEHeader.Magic.ToString() -ne 'PE32Plus') { throw 'Expected Windows x64 executable' }
    $position = $table.RelativeVirtualAddress
    if ($position -le 0 -or $position + $table.Size -ne $stream.Length) { throw 'Invalid certificate table' }
    $stream.Position = $position
    $binary = [System.IO.BinaryReader]::new($stream)
    $size = $binary.ReadUInt32()
    if ($binary.ReadUInt16() -ne 512 -or $binary.ReadUInt16() -ne 2 -or $size -gt $table.Size) { throw 'Invalid certificate header' }
    $cms = [System.Security.Cryptography.Pkcs.SignedCms]::new()
    $cms.Decode($binary.ReadBytes($size - 8))
}
finally { $pe.Dispose(); $stream.Dispose() }
if ($cms.SignerInfos.Count -ne 1 -or $cms.SignerInfos[0].Certificate.Thumbprint -ne $public.Thumbprint) { throw 'Incorrect signing certificate' }
$cms.CheckSignature($true)
Write-Output "Authenticode CMS signature matches certificate $($public.Thumbprint)"
Write-Output "CMS content $($cms.ContentInfo.ContentType.Value) / offset $offset / table $position / length $size"
$chain = [System.Security.Cryptography.X509Certificates.X509Chain]::new()
try {
    $chain.ChainPolicy.TrustMode = [System.Security.Cryptography.X509Certificates.X509ChainTrustMode]::CustomRootTrust
    [void]$chain.ChainPolicy.CustomTrustStore.Add($public)
    [void]$chain.ChainPolicy.ApplicationPolicy.Add([System.Security.Cryptography.Oid]::new('1.3.6.1.5.5.7.3.3'))
    $chain.ChainPolicy.DisableCertificateDownloads = $true
    if (-not $chain.Build($cms.SignerInfos[0].Certificate)) { throw "Private verification failed $($chain.ChainStatus.StatusInformation)" }
    Write-Output 'Certificate chain verified using a process-only custom trust store.'
} finally { $chain.Dispose() }
$timestampAttr = $cms.SignerInfos[0].UnsignedAttributes | Where-Object { $_.Oid.Value -eq '1.3.6.1.4.1.311.3.3.1' }
$token = $null
$length = 0
$tsaCert = $null
if (-not [System.Security.Cryptography.Pkcs.Rfc3161TimestampToken]::TryDecode($timestampAttr.Values[0].RawData,[ref]$token,[ref]$length)) { throw 'Timestamp missing' }
if (-not $token.VerifySignatureForSignerInfo($cms.SignerInfos[0],[ref]$tsaCert,$null)) { throw 'Timestamp mismatch' }
Write-Output "Verified timestamp $($token.TokenInfo.Timestamp.ToString('o')) from $($tsaCert.Subject)"
# Verify the PE image digest described by the signed SpcIndirectDataContent.
if ($cms.ContentInfo.ContentType.Value -ne '1.3.6.1.4.1.311.2.1.4') { throw 'Missing Authenticode content' }
$reader = [System.Formats.Asn1.AsnReader]::new($cms.ContentInfo.Content, [System.Formats.Asn1.AsnEncodingRules]::DER)
$content = $reader.ReadSequence()
$reader.ThrowIfNotEmpty()
[void]$content.ReadSequence()
$digestInfo = $content.ReadSequence()
$content.ThrowIfNotEmpty()
if ($digestInfo.ReadSequence().ReadObjectIdentifier() -ne '2.16.840.1.101.3.4.2.1') {throw 'Expected SHA256 digest'}
$expectedDigest = [System.Convert]::ToHexString($digestInfo.ReadOctetString())
$digestInfo.ThrowIfNotEmpty()
$bytes = [System.IO.File]::ReadAllBytes($exe)
$hash = [System.Security.Cryptography.IncrementalHash]::CreateHash([System.Security.Cryptography.HashAlgorithmName]::SHA256)
try {
    # The Windows x64 app and setup images have contiguous raw sections.
    # Include any .NET bundle up to the signature.
    $hash.AppendData($bytes,0,$offset+64)
    $hash.AppendData($bytes,$offset+68,76)
    $hash.AppendData($bytes,$offset+152,$position-$offset-152)
    $digest = [System.Convert]::ToHexString($hash.GetHashAndReset())
    if ($digest -ne $expectedDigest) { throw 'Authenticode file digest mismatch' }
    Write-Output "Verified PE file digest $digest"
} finally { $hash.Dispose() }

if ($Installer) {
    $target = Join-Path $share 'Installer'
    [void][System.IO.Directory]::CreateDirectory($target)
    if ((Get-Item -LiteralPath $target).Attributes -band [IO.FileAttributes]::ReparsePoint) {throw 'Linked installer folder'}
    $setup = Join-Path $target "$stem.exe"
    $hash = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash
    $binary = [Reflection.Assembly]::Load($bytes)
    if ($binary.GetType('GraceboundSetup.SetupTests') -or $binary.EntryPoint.DeclaringType.FullName -ne 'GraceboundSetup.Program') {
        throw 'Incorrect entry point in release.'
    }
    foreach ($asset in @('Gracebound.msi','Gracebound-Friends.cer')) {
        $stream = $binary.GetManifestResourceStream($asset)
        if (!$stream) {throw "Missing $asset"}
        $file = if ($asset.EndsWith('.cer')) { $certificate } else { Join-Path $root '.work\setup\Gracebound.msi' }
        try {
            if ((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath $file).Hash) {throw "Changed resource $asset"}
        } finally { $stream.Dispose() }
    }
    Copy-Item -LiteralPath $exe -Destination $setup -Force
    if ((Get-FileHash -LiteralPath $setup).Hash -ne $hash) {throw 'Installer copy mismatch'}
    $note = @"
Gracebound Setup $Version | Windows x64
The publisher is Gracebound Friends (self-signed).

Before you open the installer, compare the full SHA-256 value below.
In the folder where you saved it, type powershell in the File Explorer
address bar, press Enter and run this read-only command.

(Get-FileHash -LiteralPath '.\$stem.exe' -Algorithm SHA256).Hash

Installer SHA-256
$hash

If the value differs, stop. Keep Windows protections enabled.

Choose Install Gracebound for the desktop and Start menu shortcuts.
You can leave the trust box unchecked. If you want persistent trust,
choose View fingerprint and compare the complete values below before
checking the box. If Windows asks, confirm only if the thumbprint matches.

Public certificate SHA-256
$((Get-FileHash -LiteralPath $certificate -Algorithm SHA256).Hash)

Windows thumbprint
$($public.Thumbprint)

Trust applies to your Windows account and can also cover other software
signed with the same key. It persists after uninstall. To remove it, open
certmgr.msc, choose Trusted Root Certification Authorities > Certificates
and remove only the Gracebound Friends certificate matching this thumbprint.
"@
    Set-Content -LiteralPath (Join-Path $share "Gracebound-Setup-$Version-SEND-SEPARATELY.txt") -Value $note -Encoding ascii
    Write-Output "Published signed setup $setup"
    Write-Output "Setup SHA-256 $hash"
    return
}

# Distribute only the tested EXE, public CER, and the two text guides.
$guides = @{'SIGNED-START-HERE.txt' = 'START-HERE.txt'; 'VERIFY-AND-TRUST.txt' = 'VERIFY-AND-TRUST.txt'}
foreach ($label in $guides.Keys) {
    $template = Get-Content -LiteralPath (Join-Path $root "docs\$label") -Raw
    $content = $template.Replace('{VERSION}', $Version).Replace('{EXE}', "$stem.exe")
    $plain = ($content -split '\r?\n') -join [Environment]::NewLine
    Set-Content -LiteralPath (Join-Path $dir $guides[$label]) -Value $plain -Encoding ascii -NoNewline
}
$files = @('START-HERE.txt', 'VERIFY-AND-TRUST.txt', 'Gracebound-Friends.cer', "$stem.exe")
$zip = Join-Path $dir "$stem.zip"
$stage = Join-Path $dir ([guid]::NewGuid().ToString() + '.zip')
$archive = [System.IO.Compression.ZipFile]::Open($stage, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $files) {
        $path = Join-Path $dir $file
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $path, $file, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally { $archive.Dispose() }
$check = [System.IO.Compression.ZipFile]::OpenRead($stage)
try {
    if ($check.Entries.Count -ne $files.Count) { throw 'Unexpected ZIP contents' }
    foreach ($file in $files) {
        $s = $check.GetEntry($file).Open()
        try {
            if ((Get-FileHash -InputStream $s -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath (Join-Path $dir $file) -Algorithm SHA256).Hash) {throw "Archive verification failed for $file"}
        } finally { $s.Dispose() }
    }
} finally { $check.Dispose() }
Move-Item -LiteralPath $stage -Destination $zip -Force
$note = @"
Gracebound $Version | Windows x64
I signed this release as Gracebound Friends (self-signed).
Please match these numbers with VERIFY-AND-TRUST.txt after extracting.
The trust step is optional. Stop if the numbers differ.

SHA-256 of Gracebound-Friends.cer
$((Get-FileHash -LiteralPath $certificate -Algorithm SHA256).Hash)

SHA-256 of $stem.exe
$((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash)

Windows certificate thumbprint (40 digits)
$($public.Thumbprint)

SHA-256 of $stem.zip
$((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash)
"@
Set-Content -LiteralPath (Join-Path $share "Gracebound-$Version-SEND-SEPARATELY.txt") -Value $note -Encoding ascii
Write-Output "Verified ZIP $zip and created the separate verification note."

