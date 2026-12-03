# Renderiza las ilustraciones de art/*.html a img/ en alta resolución (2x) con Edge sin interfaz
# y las convierte a WebP + JPEG con Pillow (pip install pillow).
#   powershell -ExecutionPolicy Bypass -File scripts\render-art.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
$tmp = Join-Path $env:TEMP 'rmusic-art'
New-Item -ItemType Directory -Force $tmp | Out-Null
$jobs = @(
  @{ name = 'hero'; w = 1600; h = 1000; out = @(2400, 1500) },
  @{ name = 'biblioteca'; w = 1200; h = 900; out = @(1200, 900) },
  @{ name = 'letras'; w = 1200; h = 900; out = @(1200, 900) },
  @{ name = 'connect'; w = 1200; h = 900; out = @(1200, 900) },
  @{ name = 'og'; w = 1200; h = 630; out = @(1200, 630) }
)
foreach ($job in $jobs) {
  $src = 'file:///' + ((Join-Path $root "art\$($job.name).html") -replace '\\', '/' -replace ' ', '%20')
  $png = Join-Path $tmp "$($job.name).png"
  & $edge --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 "--window-size=$($job.w),$($job.h)" "--user-data-dir=$tmp\profile" "--screenshot=$png" $src | Out-Null
  python -c "from PIL import Image; im=Image.open(r'$png').convert('RGB').resize(($($job.out[0]),$($job.out[1])), Image.LANCZOS); im.save(r'$root\RMusic\img\$($job.name).webp', quality=86, method=6); im.save(r'$root\RMusic\img\$($job.name).jpg', quality=88, optimize=True, progressive=True)"
  Write-Host "RMusic\img\$($job.name) listo"
}

# Teléfono de la portada: fondo transparente, se guarda como WebP y PNG con canal alfa.
$src = 'file:///' + ((Join-Path $root 'art\phone.html') -replace '\', '/' -replace ' ', '%20')
$png = Join-Path $tmp 'phone.png'
& $edge --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 --force-device-scale-factor=2 '--window-size=720,1440' "--user-data-dir=$tmp\profile" "--screenshot=$png" $src | Out-Null
python -c "from PIL import Image; im=Image.open(r'$png').convert('RGBA').resize((900,1800), Image.LANCZOS); im.save(r'$root\RMusic\img\phone.webp', quality=88, method=6); im.save(r'$root\RMusic\img\phone.png', optimize=True)"
Write-Host 'RMusic\img\phone listo'
