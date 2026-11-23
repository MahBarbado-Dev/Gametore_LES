param(
  [string]$Pptx,
  [string]$OutDir
)
$ErrorActionPreference = "Stop"
if (Test-Path $OutDir) { Remove-Item $OutDir -Recurse -Force }
New-Item -ItemType Directory -Path $OutDir | Out-Null
$ppt = New-Object -ComObject PowerPoint.Application
try {
  $pres = $ppt.Presentations.Open($Pptx, $true, $false, $false)
  $pres.Export($OutDir, "PNG", 1600, 900)
  $pres.Close()
  Write-Output "exported"
} finally {
  $ppt.Quit()
}
