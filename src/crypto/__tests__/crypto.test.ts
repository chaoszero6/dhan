import { createVaultHeader, decryptWithPassphrase, encryptWithPassphrase, fromB64, maskId, open, openString, randomBytes, rewrapVaultHeader, seal, sealString, toB64, unlockVaultHeader } from '../core';

const FAST = { N: 2 ** 10, r: 8, p: 1 };

describe('crypto core', () => {
  it('base64 round-trips all lengths', () => {
    for (let n = 0; n < 40; n++) {
      const b = randomBytes(n);
      expect(Array.from(fromB64(toB64(b)))).toEqual(Array.from(b));
    }
    expect(toB64(new TextEncoder().encode('hello'))).toBe(Buffer.from('hello').toString('base64'));
  });

  it('seal/open round-trip and detects tampering', () => {
    const key = randomBytes(32);
    const s = seal(key, new TextEncoder().encode('Aadhaar 1234 5678 9012'));
    expect(new TextDecoder().decode(open(key, s))).toBe('Aadhaar 1234 5678 9012');
    const bad = s.slice();
    bad[20] ^= 1;
    expect(() => open(key, bad)).toThrow();
    expect(() => open(randomBytes(32), s)).toThrow();
  });

  it('nonces are unique per encryption', () => {
    const key = randomBytes(32);
    expect(sealString(key, 'x')).not.toBe(sealString(key, 'x'));
    expect(openString(key, sealString(key, 'PAN ABCDE1234F'))).toBe('PAN ABCDE1234F');
  });

  it('vault header: right PIN unlocks, wrong PIN fails, rewrap keeps DEK', async () => {
    const { header, dek } = await createVaultHeader('482913', FAST);
    const got = await unlockVaultHeader(header, '482913');
    expect(Array.from(got)).toEqual(Array.from(dek));
    await expect(unlockVaultHeader(header, '000000')).rejects.toThrow();
    const h2 = await rewrapVaultHeader(header, dek, 'new-pass');
    expect(Array.from(await unlockVaultHeader(h2, 'new-pass'))).toEqual(Array.from(dek));
    await expect(unlockVaultHeader(h2, '482913')).rejects.toThrow();
  });

  it('passphrase backup round-trip', async () => {
    const blob = await encryptWithPassphrase('correct horse', JSON.stringify({ a: 1 }), FAST);
    expect(JSON.parse(await decryptWithPassphrase('correct horse', blob))).toEqual({ a: 1 });
    await expect(decryptWithPassphrase('wrong', blob)).rejects.toThrow();
  });

  it('default KDF params work (N=2^15)', async () => {
    const { header } = await createVaultHeader('1234');
    expect(header.kdf.N).toBe(32768);
    await expect(unlockVaultHeader(header, '1234')).resolves.toHaveLength(32);
  }, 30000);

  it('masks ids keeping separators', () => {
    expect(maskId('1234 5678 9012')).toBe('XXXX XXXX 9012');
    expect(maskId('ABCDE1234F')).toBe('XXXXXX234F');
  });
});
