/**
 * Unit tests of the internal "who is calling" token: a person's or a service's, signed and
 * checked with INTERNAL_SECRET.
 */
import { JwtService } from '@nestjs/jwt';
import { staff } from '../testing/fakes';
import { readContext, signServiceContext, signUserContext } from './caller-token';

const SECRET = 'x'.repeat(40);

describe('caller token', () => {
  beforeEach(() => (process.env.INTERNAL_SECRET = SECRET));

  it("carries a person's details", () => {
    const user = staff(['students.student.view']);
    expect(readContext(signUserContext(user))).toEqual({ kind: 'user', user });
  });

  it('carries a service name', () => {
    expect(readContext(signServiceContext('students'))).toEqual({
      kind: 'service',
      service: 'students',
    });
  });

  it('refuses a token signed with another secret or of an unknown kind', () => {
    const token = signServiceContext('students');
    process.env.INTERNAL_SECRET = 'y'.repeat(40);
    expect(() => readContext(token)).toThrow();
    const odd = new JwtService({}).sign(
      { k: 'z' },
      { secret: 'y'.repeat(40), issuer: 'eduplatform' },
    );
    expect(() => readContext(odd)).toThrow('Unknown internal token');
  });

  it('needs a long secret', () => {
    process.env.INTERNAL_SECRET = 'short';
    expect(() => signServiceContext('students')).toThrow('INTERNAL_SECRET');
    delete process.env.INTERNAL_SECRET;
    expect(() => signServiceContext('students')).toThrow('INTERNAL_SECRET');
  });
});
