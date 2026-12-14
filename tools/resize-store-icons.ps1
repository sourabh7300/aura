# Makes the Microsoft Store logo sizes from assets/icons/icon-512.png.
# Run from the AURA folder:
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools/resize-store-icons.ps1

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'assets\icons\icon-512.png'
$outDir = Join-Path $root 'store-art'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$img = [System.Drawing.Image]::FromFile($src)

function Save-Square($size, $name) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($img, 0, 0, $size, $size)
  $g.Dispose()
  $path = Join-Path $outDir $name
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output "$name $size x $size"
}

Save-Square 300 'logo-300.png'
Save-Square 150 'logo-150.png'
Save-Square 71  'logo-71.png'

$img.Dispose()
Write-Output "saved to $outDir"
