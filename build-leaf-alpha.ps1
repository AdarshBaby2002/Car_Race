param([string]$TexturePath = 'assets/environment-source/tree_small_02/textures/tree_small_02_leaves_diff_1k.jpg')
Add-Type -AssemblyName System.Drawing
$source = Join-Path $PSScriptRoot $TexturePath
$target = [System.IO.Path]::ChangeExtension($source, '.png')
$inputBitmap = [System.Drawing.Bitmap]::new($source)
$outputBitmap = [System.Drawing.Bitmap]::new($inputBitmap.Width, $inputBitmap.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
try {
  for ($y = 0; $y -lt $inputBitmap.Height; $y++) {
    for ($x = 0; $x -lt $inputBitmap.Width; $x++) {
      $pixel = $inputBitmap.GetPixel($x, $y)
      $brightness = [Math]::Max($pixel.R, [Math]::Max($pixel.G, $pixel.B))
      $alpha = [int][Math]::Clamp(($brightness - 14) * 255 / 30, 0, 255)
      $outputBitmap.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($alpha, $pixel.R, $pixel.G, $pixel.B))
    }
  }
  $outputBitmap.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
} finally {
  $inputBitmap.Dispose()
  $outputBitmap.Dispose()
}
