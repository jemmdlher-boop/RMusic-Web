// Lectura mínima de APK sin dependencias: ZIP, AndroidManifest.xml binario y bloque de firma v2/v3.
// Se usa para validar cada APK que sube un administrador antes de aceptarla.
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const SIG_BLOCK_MAGIC = 'APK Sig Block 42';
const V2_ID = 0x7109871a;
const V3_ID = 0xf05368c0;
const V31_ID = 0x1b93ad61;

const ATTR_VERSION_CODE = 0x0101021b;
const ATTR_VERSION_NAME = 0x0101021c;
const ATTR_MIN_SDK = 0x0101020c;
const ATTR_DEBUGGABLE = 0x0101000f;

export class ApkError extends Error {}

function readAt(fd, position, length) {
  const buffer = Buffer.alloc(length);
  const read = fs.readSync(fd, buffer, 0, length, position);
  if (read !== length) throw new ApkError('Archivo truncado.');
  return buffer;
}

function findEocd(fd, size) {
  const tailLength = Math.min(size, 65535 + 22);
  const tail = readAt(fd, size - tailLength, tailLength);
  for (let i = tailLength - 22; i >= 0; i--) {
    if (tail.readUInt32LE(i) === EOCD_SIG) {
      return {
        entries: tail.readUInt16LE(i + 10),
        cdSize: tail.readUInt32LE(i + 12),
        cdOffset: tail.readUInt32LE(i + 16),
      };
    }
  }
  throw new ApkError('No es un archivo ZIP/APK válido.');
}

function readEntry(fd, cd, wanted, { exists = false } = {}) {
  let p = 0;
  while (p + 46 <= cd.length) {
    if (cd.readUInt32LE(p) !== CD_SIG) throw new ApkError('Directorio ZIP dañado.');
    const method = cd.readUInt16LE(p + 10);
    const compSize = cd.readUInt32LE(p + 20);
    const size = cd.readUInt32LE(p + 24);
    const nameLength = cd.readUInt16LE(p + 28);
    const extraLength = cd.readUInt16LE(p + 30);
    const commentLength = cd.readUInt16LE(p + 32);
    const localOffset = cd.readUInt32LE(p + 42);
    const name = cd.toString('utf8', p + 46, p + 46 + nameLength);
    if (name === wanted) {
      if (exists) return true;
      if (size > 8 * 1024 * 1024 || compSize > 8 * 1024 * 1024) throw new ApkError(`${wanted} es demasiado grande.`);
      const local = readAt(fd, localOffset, 30);
      if (local.readUInt32LE(0) !== LOCAL_SIG) throw new ApkError('Cabecera ZIP dañada.');
      const dataStart = localOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
      const raw = readAt(fd, dataStart, compSize);
      if (method === 0) return raw;
      if (method === 8) return zlib.inflateRawSync(raw, { maxOutputLength: 8 * 1024 * 1024 });
      throw new ApkError('Compresión ZIP no admitida.');
    }
    p += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

// ---------- AndroidManifest.xml binario (AXML) ----------
function parseStringPool(buf, start) {
  const headerSize = buf.readUInt16LE(start + 2);
  const count = buf.readUInt32LE(start + 8);
  const flags = buf.readUInt32LE(start + 16);
  const stringsStart = buf.readUInt32LE(start + 20);
  const utf8 = (flags & 0x100) !== 0;
  const strings = new Array(count);
  for (let i = 0; i < count; i++) {
    let p = start + stringsStart + buf.readUInt32LE(start + headerSize + i * 4);
    if (utf8) {
      let chars = buf[p++];
      if (chars & 0x80) chars = ((chars & 0x7f) << 8) | buf[p++];
      let bytes = buf[p++];
      if (bytes & 0x80) bytes = ((bytes & 0x7f) << 8) | buf[p++];
      strings[i] = buf.toString('utf8', p, p + bytes);
    } else {
      let chars = buf.readUInt16LE(p); p += 2;
      if (chars & 0x8000) { chars = ((chars & 0x7fff) << 16) | buf.readUInt16LE(p); p += 2; }
      strings[i] = buf.toString('utf16le', p, p + chars * 2);
    }
  }
  return strings;
}

function parseManifest(buf) {
  if (buf.length < 8 || buf.readUInt16LE(0) !== 0x0003) throw new ApkError('AndroidManifest.xml no es binario.');
  let strings = [];
  let resourceIds = [];
  const result = { packageName: null, versionCode: null, versionName: null, minSdk: null, debuggable: false };
  let p = buf.readUInt16LE(2);
  while (p + 8 <= buf.length) {
    const type = buf.readUInt16LE(p);
    const headerSize = buf.readUInt16LE(p + 2);
    const size = buf.readUInt32LE(p + 4);
    if (size < 8) break;
    if (type === 0x0001) strings = parseStringPool(buf, p);
    else if (type === 0x0180) {
      resourceIds = [];
      for (let q = p + headerSize; q < p + size; q += 4) resourceIds.push(buf.readUInt32LE(q));
    } else if (type === 0x0102) {
      const ext = p + 16;
      const element = strings[buf.readUInt32LE(ext + 4)];
      const attrStart = buf.readUInt16LE(ext + 8);
      const attrSize = buf.readUInt16LE(ext + 10);
      const attrCount = buf.readUInt16LE(ext + 12);
      for (let i = 0; i < attrCount; i++) {
        const a = ext + attrStart + i * attrSize;
        const nameIndex = buf.readUInt32LE(a + 4);
        const rawIndex = buf.readInt32LE(a + 8);
        const dataType = buf[a + 15];
        const data = buf.readUInt32LE(a + 16);
        const resId = resourceIds[nameIndex];
        const name = strings[nameIndex];
        const asString = rawIndex >= 0 ? strings[rawIndex] : (dataType === 0x03 ? strings[data] : null);
        const asInt = dataType >= 0x10 && dataType <= 0x1f ? data : null;
        if (element === 'manifest') {
          if (name === 'package') result.packageName = asString;
          else if (resId === ATTR_VERSION_CODE || name === 'versionCode') result.versionCode = asInt ?? (asString ? Number(asString) : null);
          else if (resId === ATTR_VERSION_NAME || name === 'versionName') result.versionName = asString;
        } else if (element === 'uses-sdk' && (resId === ATTR_MIN_SDK || name === 'minSdkVersion')) {
          result.minSdk = asInt;
        } else if (element === 'application' && (resId === ATTR_DEBUGGABLE || name === 'debuggable')) {
          result.debuggable = asInt !== null ? asInt !== 0 : asString === 'true';
        }
      }
    }
    p += size;
  }
  return result;
}

// ---------- Bloque de firma APK v2 / v3 ----------
function lengthPrefixed(buf, offset) {
  if (offset + 4 > buf.length) throw new ApkError('Bloque de firma dañado.');
  const length = buf.readUInt32LE(offset);
  const start = offset + 4;
  if (start + length > buf.length) throw new ApkError('Bloque de firma dañado.');
  return { value: buf.subarray(start, start + length), next: start + length };
}

function firstSignerCertificate(value) {
  const signers = lengthPrefixed(value, 0).value;
  const signer = lengthPrefixed(signers, 0).value;
  const signedData = lengthPrefixed(signer, 0).value;
  const digests = lengthPrefixed(signedData, 0);
  const certificates = lengthPrefixed(signedData, digests.next).value;
  return lengthPrefixed(certificates, 0).value;
}

function readSigningCertificate(fd, cdOffset) {
  if (cdOffset < 32) return null;
  const footer = readAt(fd, cdOffset - 24, 24);
  if (footer.toString('latin1', 8, 24) !== SIG_BLOCK_MAGIC) return null;
  const blockSize = Number(footer.readBigUInt64LE(0));
  if (blockSize < 24 || blockSize > 64 * 1024 * 1024 || blockSize + 8 > cdOffset) throw new ApkError('Bloque de firma dañado.');
  const block = readAt(fd, cdOffset - blockSize - 8, blockSize + 8);
  const pairs = new Map();
  let p = 8;
  while (p + 12 <= block.length - 24) {
    const length = Number(block.readBigUInt64LE(p));
    const id = block.readUInt32LE(p + 8);
    if (length < 4 || p + 8 + length > block.length - 24) throw new ApkError('Bloque de firma dañado.');
    pairs.set(id, block.subarray(p + 12, p + 8 + length));
    p += 8 + length;
  }
  for (const [id, scheme] of [[V31_ID, 'v3.1'], [V3_ID, 'v3'], [V2_ID, 'v2']]) {
    if (pairs.has(id)) return { scheme, certificate: firstSignerCertificate(pairs.get(id)) };
  }
  return null;
}

/**
 * Inspecciona una APK en disco. No verifica criptográficamente la firma (eso lo hace Android al
 * instalar); extrae el certificado para fijarlo y compararlo entre versiones.
 */
export function inspectApk(path) {
  const fd = fs.openSync(path, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    if (size < 1024) throw new ApkError('El archivo es demasiado pequeño para ser una APK.');
    if (readAt(fd, 0, 4).readUInt32LE(0) !== LOCAL_SIG) throw new ApkError('El archivo no es una APK (ZIP).');
    const eocd = findEocd(fd, size);
    if (eocd.cdOffset === 0xffffffff || eocd.cdOffset + eocd.cdSize > size) throw new ApkError('ZIP64 o directorio inválido.');
    const cd = readAt(fd, eocd.cdOffset, eocd.cdSize);
    const manifestBytes = readEntry(fd, cd, 'AndroidManifest.xml');
    if (!manifestBytes) throw new ApkError('Falta AndroidManifest.xml.');
    if (!readEntry(fd, cd, 'classes.dex', { exists: true })) throw new ApkError('Falta classes.dex.');
    const manifest = parseManifest(manifestBytes);
    const signing = readSigningCertificate(fd, eocd.cdOffset);
    if (!signing) throw new ApkError('La APK no tiene firma v2/v3. Fírmala con apksigner o Gradle.');
    const der = signing.certificate;
    return {
      ...manifest,
      signatureScheme: signing.scheme,
      signerSha256: crypto.createHash('sha256').update(der).digest('hex'),
      debugCertificate: der.includes(Buffer.from('Android Debug')),
      sizeBytes: size,
    };
  } finally {
    fs.closeSync(fd);
  }
}
