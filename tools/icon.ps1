# Draw the original gold-on-charcoal mark directly at each Windows icon size.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$target = Join-Path $PSScriptRoot '..\app\Gracebound.ico'
$icon = [System.IO.BinaryWriter]::new([System.IO.File]::Create($target))
try {
    $sizes = @(16, 24, 32, 48, 64, 128, 256)
    $icon.Write([uint16]0)
    $icon.Write([uint16]1)
    $icon.Write([uint16]$sizes.Count)
    $images = [System.Collections.Generic.List[byte[]]]::new()
    $offset = 6 + 16 * $sizes.Count
    foreach ($size in $sizes) {
        $bitmap = [System.Drawing.Bitmap]::new($size, $size)
        $canvas = [System.Drawing.Graphics]::FromImage($bitmap)
        $canvas.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $canvas.ScaleTransform($size / 256.0, $size / 256.0)
        $back = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(19,28,25))
        $highlight = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(249,219,148))
        $light = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(222,183,105),9)
        $thin = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(171,140,89),4)
        $canvas.FillEllipse($back, 3, 3, 250, 250)
        $canvas.DrawEllipse($thin, 8, 8, 240, 240)
        $canvas.DrawEllipse($light, 58, 54, 140, 140)
        if ($size -gt 24) {
            $canvas.DrawEllipse($thin, 69, 65, 118, 118)
            foreach ($angle in @(45,135,225,315)) {
                $canvas.ResetTransform()
                $canvas.ScaleTransform($size / 256.0, $size / 256.0)
                $canvas.TranslateTransform(128,124)
                $canvas.RotateTransform($angle)
                $canvas.DrawLine($thin,0,40,0,108)
            }
            $canvas.ResetTransform()
            $canvas.ScaleTransform($size / 256.0, $size / 256.0)
        }
        $canvas.DrawLine($light, 29, 124, 227, 124)
        $blade = [System.Drawing.Point[]] @(
            [System.Drawing.Point]::new(128,16),[System.Drawing.Point]::new(146,139),
            [System.Drawing.Point]::new(128,181),[System.Drawing.Point]::new(110,139)
        )
        $canvas.FillPolygon($highlight,$blade)
        $canvas.DrawLine($light,128,164,128,230)
        $canvas.DrawLine($light,90,156,166,156)
        $canvas.FillEllipse($highlight,119,212,18,18)
        $stream = [System.IO.MemoryStream]::new()
        $bitmap.Save($stream,[System.Drawing.Imaging.ImageFormat]::Png)
        $bytes = $stream.ToArray()
        $images.Add($bytes)
        foreach($n in @(($size % 256), ($size % 256), 0, 0)) { $icon.Write([byte]$n) }
        $icon.Write([uint16]1)
        $icon.Write([uint16]32)
        $icon.Write([int]$bytes.Length)
        $icon.Write([int]$offset)
        $offset += $bytes.Length
        foreach ($obj in @($canvas,$bitmap,$stream,$light,$thin,$highlight,$back)) { $obj.Dispose() }
    }
    foreach ($bytes in $images) { $icon.Write($bytes) }
} finally {
    $icon.Dispose()
}
