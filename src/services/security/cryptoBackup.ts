export interface EncryptedEnvelope {
  format: 'INFRACHECK_ENCRYPTED_BACKUP';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltB64: string;
  ivB64: string;
  cipherB64: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  const arr = Array.from(new Uint8Array(digest));
  return arr.map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltCopy.buffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export async function encryptBackupString(
  plainJson: string,
  password: string
): Promise<string> {
  if (!password || password.length < 4) {
    throw new Error('La contraseña de cifrado debe tener al menos 4 caracteres.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 120000;
  const key = await deriveAesKey(password, salt, iterations, ['encrypt']);
  const encoded = new TextEncoder().encode(plainJson);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  const envelope: EncryptedEnvelope = {
    format: 'INFRACHECK_ENCRYPTED_BACKUP',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations,
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    cipherB64: bytesToBase64(new Uint8Array(cipherBuffer)),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackupString(
  envelopeJson: string,
  password: string
): Promise<string> {
  let envelope: EncryptedEnvelope;
  try {
    envelope = JSON.parse(envelopeJson) as EncryptedEnvelope;
  } catch {
    throw new Error('El archivo cifrado no tiene un formato JSON válido.');
  }
  if (envelope.format !== 'INFRACHECK_ENCRYPTED_BACKUP' || envelope.version !== 1) {
    throw new Error('Formato de respaldo cifrado no reconocido.');
  }
  const salt = base64ToBytes(envelope.saltB64);
  const iv = base64ToBytes(envelope.ivB64);
  const cipher = base64ToBytes(envelope.cipherB64);
  const ivCopy = new Uint8Array(iv.byteLength);
  ivCopy.set(iv);
  const cipherCopy = new Uint8Array(cipher.byteLength);
  cipherCopy.set(cipher);

  const key = await deriveAesKey(password, salt, envelope.iterations || 120000, ['decrypt']);
  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivCopy },
      key,
      cipherCopy
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('Contraseña incorrecta o archivo de respaldo alterado.');
  }
}

export function sanitizeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  let str = String(raw);
  // Protect against spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str;
}

export function sanitizeFileName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'archivo';
}
