/**
 * Unit tests of the request id kept for the length of a request.
 */
import { currentRequestId, requestContextMiddleware } from './request-context';

describe('request context', () => {
  it("keeps the gateway's request id while the request runs", () => {
    let seen: string | undefined;
    requestContextMiddleware(
      { headers: { 'x-request-id': 'r-1' } } as never,
      {} as never,
      () => (seen = currentRequestId()),
    );
    expect(seen).toBe('r-1');
    expect(currentRequestId()).toBeUndefined();
  });

  it('uses "-" without one', () => {
    let seen: string | undefined;
    requestContextMiddleware(
      { headers: {} } as never,
      {} as never,
      () => (seen = currentRequestId()),
    );
    expect(seen).toBe('-');
  });
});
