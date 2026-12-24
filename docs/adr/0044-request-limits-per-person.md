# ADR-0044: Request limits per person, and a login limit that fits a whole college

Status: Accepted
Date: 2026-12-24

Amends ADR-0028 (point 1, the limits per address).

## Context

Browser tests with many users behind one address showed that the limits of ADR-0028 stop normal use. A college has one internet address for everybody:

- only 10 people could log in per minute; the eleventh saw "ThrottlerException: Too Many Requests";
- the general limit (300 per minute and endpoint) was shared too. Every page asks `GET /auth/me`, so 300 page views per minute of the whole college ended in an error page.

## Decision

1. **A logged-in person has their own limit**: 300 requests per minute and endpoint, counted by the person in the gateway's signed `x-edu-context`, not by address. `VisitorThrottlerGuard` (`libs/common/src/guards/service-guards.ts`) does this in every service.
2. **Without a login the address counts**, as before (login, biometric devices).
3. **Login: 100 attempts per minute per address** instead of 10. Guessing one person's password is stopped by the account lock (5 wrong passwords, 15 minutes), which doesn't depend on the address.
4. **The answer says what to do**: "Too many requests in a short time. Wait a minute and try again."

## Consequences

- One address can now try 100 passwords per minute spread over different accounts (it was 10). The lock allows at most 5 per account, every attempt is in the audit log, and temporary passwords are random.
- The counts are in the memory of each service process. With several copies of a service, each counts for itself.
