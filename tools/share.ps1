# Package the single-file build. Only the app and a short plain text guide ship.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$binary = Get-Item -LiteralPath (Join-Path $root '.work\friend-build\Gracebound.exe')
$version = ([version]$binary.VersionInfo.FileVersion).ToString(3)
$stem = "Gracebound-$version-Windows-x64"
$share = Join-Path $root 'Share'
[System.IO.Directory]::CreateDirectory($share) | Out-Null
if ((Get-Item -LiteralPath $share).Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
    throw 'Expected a regular Share directory.'
}
$filename = "$stem.exe"
$direct = Join-Path $share $filename
$zip = Join-Path $share "$stem.zip"
$guide = (Get-Item -LiteralPath (Join-Path $root 'docs\START-HERE.txt')).FullName
$entries = [ordered]@{ $filename = $binary.FullName; 'START-HERE.txt' = $guide }
$staging = Join-Path $root ('.work\share-' + [guid]::NewGuid() + '.zip')
$archive = [System.IO.Compression.ZipFile]::Open($staging, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($name in $entries.Keys) {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $archive, $entries[$name], $name, [System.IO.Compression.CompressionLevel]::Optimal
        ) | Out-Null
    }
} finally {
    $archive.Dispose()
}
$reader = [System.IO.Compression.ZipFile]::OpenRead($staging)
try {
    if ($reader.Entries.Count -ne $entries.Count) { throw 'Unexpected entries in archive.' }
    foreach ($name in $entries.Keys) {
        $stream = $reader.GetEntry($name).Open()
        try {
            $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
            if ($hash -ne (Get-FileHash -LiteralPath $entries[$name] -Algorithm SHA256).Hash) {
                throw "Verification failed for $name"
            }
        } finally { $stream.Dispose() }
    }
} finally { $reader.Dispose() }
Copy-Item -LiteralPath $binary.FullName -Destination $direct -Force
if ((Get-FileHash -LiteralPath $direct).Hash -ne (Get-FileHash -LiteralPath $binary.FullName).Hash) {
    throw 'Standalone binary differs from build output.'
}
Move-Item -LiteralPath $staging -Destination $zip -Force
$hashes = foreach ($path in @($direct, $zip)) {
    $item = Get-FileHash -LiteralPath $path -Algorithm SHA256
    "$($item.Hash.ToLowerInvariant())  $(Split-Path -Leaf $path)"
}
Set-Content -LiteralPath (Join-Path $share "$stem-SHA256.txt") -Value $hashes -Encoding ascii
Write-Output $hashes

