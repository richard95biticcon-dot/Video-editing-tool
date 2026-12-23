import { describe, expect, it } from 'vitest';
import { resolveApiUrl } from './api-url.mjs';

describe('resolveApiUrl', () => {
  it('accepts the https address of a community', () => {
    expect(resolveApiUrl('https://guild.example.com')).toEqual({ ok: true, url: 'https://guild.example.com', cleartext: false });
    expect(resolveApiUrl(' https://guild.example.com:8443/ ')).toEqual({ ok: true, url: 'https://guild.example.com:8443', cleartext: false });
  });

  it('accepts http only for a development server on a private network, and says so', () => {
    expect(resolveApiUrl('http://192.168.1.20:8787')).toEqual({ ok: true, url: 'http://192.168.1.20:8787', cleartext: true });
    expect(resolveApiUrl('http://localhost:8787')).toMatchObject({ ok: true, cleartext: true });
    expect(resolveApiUrl('http://guild.example.com')).toMatchObject({ ok: false, message: expect.stringContaining('must use https://') });
  });

  it('refuses everything that would ship a broken app', () => {
    expect(resolveApiUrl(undefined)).toMatchObject({ ok: false, message: expect.stringContaining('Set VITE_API_URL') });
    expect(resolveApiUrl('   ')).toMatchObject({ ok: false });
    expect(resolveApiUrl('guild.example.com')).toMatchObject({ ok: false, message: expect.stringContaining('full address') });
    expect(resolveApiUrl('ftp://guild.example.com')).toMatchObject({ ok: false });
    expect(resolveApiUrl('https://guild.example.com/api')).toMatchObject({ ok: false, message: expect.stringContaining('without a path') });
    expect(resolveApiUrl('https://guild.example.com/?x=1')).toMatchObject({ ok: false });
    expect(resolveApiUrl('https://ada:secret@guild.example.com')).toMatchObject({ ok: false });
  });
});
