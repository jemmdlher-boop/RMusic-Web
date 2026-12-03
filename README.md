# RMusic · Sitio web

Sitio público de [RMusic](https://github.com/jemmdlher-boop/RMusic) para Android: **https://jemmdlher-boop.github.io/RMusic/**

Cualquiera puede descargar la APK, sin cuenta. Las APK se alojan en [GitHub Releases](https://github.com/jemmdlher-boop/jemmdlher-boop.github.io/releases) y el sitio en GitHub Pages. Es un sitio estático: HTML, CSS y JavaScript sin dependencias ni scripts externos.

## Cómo funciona

- `RMusic/version.json` describe la última versión: número, notas, tamaño, SHA-256, firma y enlace de la APK.
  - El **sitio** lo lee para mostrar la versión y apuntar el botón «Descargar APK».
  - La **app** lo consulta al abrirse (`RMUSIC_UPDATE_URL` en `gradle.properties` del proyecto Android). Si hay versión nueva, muestra el aviso, descarga la APK desde el release y verifica el SHA-256 y que la firma coincida antes de instalar.
- `RMusic/img/`: ilustraciones (incluido el teléfono de la portada) generadas desde `art/*.html` con `scripts/render-art.ps1` (Edge sin interfaz + Pillow).

## Publicar una versión nueva

1. En el proyecto Android, sube `RMUSIC_VERSION_CODE` (y `RMUSIC_VERSION_NAME`) en `gradle.properties`.
2. Compila la APK firmada (necesita `keystore.properties` y el keystore en `C:\Users\<tú>\claves`):
   ```powershell
   .\gradlew.bat :app:assembleRelease
   ```
3. Desde esta carpeta, con [GitHub CLI](https://cli.github.com/) con la sesión iniciada (`gh auth login`):
   ```powershell
   node scripts/publicar.mjs "..\RMusic-Android\app\build\outputs\apk\release\app-release.apk" "• Novedad 1`n• Novedad 2"
   ```
   El script rechaza las APK depurables o firmadas con otra clave y las que no suben el versionCode. Luego crea el release con la APK, actualiza `version.json` y lo sube. En uno o dos minutos, el sitio y las apps instaladas ven la versión nueva.

## Importante

- **El keystore (`C:\Users\<tú>\claves\rmusic-release.jks`) y `keystore.properties` nunca se suben.** Guarda copias de seguridad: sin ellos no se pueden publicar actualizaciones que las apps instaladas acepten.
- La APK es pública: cualquiera puede descargarla, analizarla o copiarla. La ofuscación de R8 solo lo hace más difícil.
