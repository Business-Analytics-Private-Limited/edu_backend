/**
 * Unit tests of @CurrentUser and @OrganizationId: what a controller method receives.
 */
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { staff, superAdmin, ORG } from '../testing/fakes';
import { CurrentUser, OrganizationId } from './current-user.decorator';

/** The function behind a parameter decorator, as Nest calls it. */
function factoryOf(decorator: () => ParameterDecorator) {
  class Probe {
    method(@decorator() _value: unknown) {}
  }
  const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, Probe, 'method');
  return (args[Object.keys(args)[0]] as { factory: (d: unknown, c: ExecutionContext) => unknown })
    .factory;
}

const contextWith = (user: unknown) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as unknown as ExecutionContext;

describe('parameter decorators', () => {
  it('@CurrentUser gives the caller', () => {
    const user = staff();
    expect(factoryOf(CurrentUser)(undefined, contextWith(user))).toBe(user);
  });

  it("@OrganizationId gives the caller's organization, only for organization users", () => {
    const organizationId = factoryOf(OrganizationId);
    expect(organizationId(undefined, contextWith(staff()))).toBe(ORG);
    expect(() => organizationId(undefined, contextWith(superAdmin()))).toThrow(ForbiddenException);
    expect(() => organizationId(undefined, contextWith(undefined))).toThrow(ForbiddenException);
  });
});
