/**
 * Unit tests of sealing secrets (two-step-login secrets) with SECRETS_KEY.
 */
import { open, seal } from './secret-box';

describe('secret box', () => {
  beforeEach(() => (process.env.SECRETS_KEY = 'k'.repeat(40)));

  it('opens what it sealed; every seal is different', () => {
    const sealed = seal('JBSWY3DPEHPK3PXP');
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(seal('JBSWY3DPEHPK3PXP')).not.toBe(sealed);
    expect(open(sealed)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('refuses something changed, unknown or sealed with another key', () => {
    const sealed = seal('secret');
    expect(() => open('v2.a.b.c')).toThrow('Unknown sealed value');
    expect(() => open('v1.a')).toThrow('Unknown sealed value');
    process.env.SECRETS_KEY = 'j'.repeat(40);
    expect(() => open(sealed)).toThrow();
  });

  it('needs a long key', () => {
    process.env.SECRETS_KEY = 'short';
    expect(() => seal('x')).toThrow('SECRETS_KEY');
  });
});
