// Publica una versión nueva de RMusic: valida la APK, crea el release en GitHub con la APK adjunta,
// actualiza version.json (lo leen el sitio y la app) y lo sube. Requiere GitHub CLI con sesión
// iniciada (gh auth login).
//   node scripts/publicar.mjs <ruta/app-release.apk> <notas.txt | "texto de novedades">
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectApk } from './apk.js';

const REPO = 'jemmdlher-boop/jemmdlher-boop.github.io';
const PACKAGE = 'com.rmusic.player';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const versionFile = path.join(root, 'RMusic', 'version.json');
const legacyDir = path.join(root, 'RMusic-Web');

const [apkPath, notesArg = ''] = process.argv.slice(2);
if (!apkPath || !fs.existsSync(apkPath)) {
  console.error('Uso: node scripts/publicar.mjs <app-release.apk> <notas.txt | "novedades">');
  process.exit(1);
}
const notes = (fs.existsSync(notesArg) ? fs.readFileSync(notesArg, 'utf8') : notesArg).trim() || 'Mejoras y correcciones.';
const fail = (message) => { console.error(`✘ ${message}`); process.exit(1); };

const info = inspectApk(apkPath);
const previous = fs.existsSync(versionFile) ? JSON.parse(fs.readFileSync(versionFile, 'utf8')) : null;
if (info.packageName !== PACKAGE) fail(`El paquete es ${info.packageName}; se esperaba ${PACKAGE}.`);
if (info.debuggable) fail('La APK es depurable. Compila con assembleRelease.');
if (info.debugCertificate) fail('La APK está firmada con el certificado de depuración. Revisa keystore.properties.');
if (previous?.versionCode && info.versionCode <= previous.versionCode) fail(`versionCode ${info.versionCode} no es mayor que ${previous.versionCode}. Súbelo en gradle.properties.`);
if (previous?.signerSha256 && previous.signerSha256 !== info.signerSha256) fail('La firma no coincide con la de la versión publicada: las apps instaladas no podrían actualizarse.');

const sha256 = crypto.createHash('sha256').update(fs.readFileSync(apkPath)).digest('hex');
const tag = `v${info.versionName}`;
const assetName = `RMusic-${info.versionName}.apk`;
const staged = path.join(path.dirname(path.resolve(apkPath)), assetName);
fs.copyFileSync(apkPath, staged);

const gh = (...args) => execFileSync('gh', args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'inherit' });

console.log(`Publicando RMusic ${info.versionName} (${info.versionCode}) · ${(info.sizeBytes / 1048576).toFixed(1)} MB · firma ${info.signerSha256.slice(0, 16)}…`);
const notesFile = path.join(root, '.release-notes.tmp');
fs.writeFileSync(notesFile, `${notes}\n\nSHA-256 de ${assetName}:\n\`${sha256}\`\n`);
try {
  gh('release', 'create', tag, staged, '--repo', REPO, '--title', `RMusic ${info.versionName}`, '--notes-file', notesFile, '--latest');
} finally {
  fs.rmSync(notesFile, { force: true });
  fs.rmSync(staged, { force: true });
}

const version = {
  packageName: info.packageName,
  versionCode: info.versionCode,
  versionName: info.versionName,
  notes,
  sizeBytes: info.sizeBytes,
  sha256,
  signerSha256: info.signerSha256,
  minSdk: info.minSdk,
  publishedAt: new Date().toISOString(),
  apkUrl: `https://github.com/${REPO}/releases/download/${tag}/${assetName}`,
};
fs.writeFileSync(versionFile, JSON.stringify(version, null, 2) + '\n');
// Las apps 1.5.0 y 1.6.0 consultan la dirección antigua (/RMusic-Web/version.json): se mantiene una copia.
fs.mkdirSync(legacyDir, { recursive: true });
fs.copyFileSync(versionFile, path.join(legacyDir, 'version.json'));
git('add', 'RMusic/version.json', 'RMusic-Web/version.json');
git('commit', '-m', `Publicar RMusic ${info.versionName}`);
git('push');
console.log(`✔ Publicada. Descarga: ${version.apkUrl}`);
console.log('  GitHub Pages tarda uno o dos minutos en mostrar la versión nueva.');
