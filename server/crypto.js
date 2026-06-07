import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

// 用 SESSION_SECRET 派生固定加密 key(32 字节)
let _key = null;
function getKey(secret) {
  if (!_key) {
    _key = scryptSync(secret, 'ad-spy-tool-key-salt', 32);
  }
  return _key;
}

const PREFIX = 'enc:v1:';
const ALGO = 'aes-256-gcm';

// 加密:enc:v1:<iv_hex>:<tag_hex>:<ciphertext_hex>
export function encrypt(plaintext, secret) {
  if (plaintext == null || plaintext === '') return plaintext;
  if (typeof plaintext === 'string' && plaintext.startsWith(PREFIX)) return plaintext; // 已加密
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, getKey(secret), iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decrypt(value, secret) {
  if (value == null || value === '') return value;
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return value; // 明文(未加密的老数据)
  const parts = value.slice(PREFIX.length).split(':');
  if (parts.length !== 3) return value;
  const [ivHex, tagHex, dataHex] = parts;
  try {
    const decipher = createDecipheriv(ALGO, getKey(secret), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch (e) {
    // 当"未配置"处理让用户重录,返原值的话密文会被当 key 用 / 前端 mask 像泄漏
    console.warn(`[crypto] 解密失败(SESSION_SECRET 变过?): ${e.message}`);
    return null;
  }
}
