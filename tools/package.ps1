# Build the portable package from an allowlist. Never walk local folders or user profiles.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$files = @(
    'Gracebound.exe', 'README.md',
    'docs/preview.png', 'docs/paypal-qr.png', 'docs/sources.md',
    'docs/Cinzel-OFL.txt', 'docs/weapon-data-license.txt', 'docs/guide-license.txt',
    'docs/dotnet-license.txt', 'docs/dotnet-notices.txt', 'docs/desktop-license.txt',
    'docs/webview2-license.txt', 'docs/webview2-notice.txt'
)
$release = Join-Path $root 'Gracebound-Windows-x64.zip'
[System.IO.Directory]::CreateDirectory((Join-Path $root '.work')) | Out-Null
$temp = Join-Path $root ('.work/package-' + [guid]::NewGuid() + '.zip')
$archive = [System.IO.Compression.ZipFile]::Open($temp, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($name in $files) {
        $file = Join-Path $root $name
        $level = if ($name -eq 'Gracebound.exe') { [System.IO.Compression.CompressionLevel]::NoCompression } else { [System.IO.Compression.CompressionLevel]::Optimal }
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file, $name, $level) | Out-Null
    }
} finally {
    $archive.Dispose()
}
$read = [System.IO.Compression.ZipFile]::OpenRead($temp)
try {
    if ($read.Entries.Count -ne $files.Count) { throw 'Package file count mismatch.' }
    foreach ($name in $files) {
        $stream = $read.GetEntry($name).Open()
        try {
            $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
            if ($hash -ne (Get-FileHash -LiteralPath (Join-Path $root $name) -Algorithm SHA256).Hash) {
                throw "Archive check failed for $name."
            }
        } finally { $stream.Dispose() }
    }
} finally { $read.Dispose() }
Move-Item -LiteralPath $temp -Destination $release -Force
Write-Output "Verified all $($files.Count) package files."
Get-FileHash -LiteralPath (Join-Path $root 'Gracebound.exe'),$release -Algorithm SHA256 | Format-Table -Property Hash,@{Name='File';Expression={Split-Path -Leaf $_.Path}} -AutoSize

