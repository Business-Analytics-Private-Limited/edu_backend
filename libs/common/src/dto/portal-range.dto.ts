/**
 * A period of days for the parent and student portal ("from" and "to", both included).
 */
import { IsDateString } from 'class-validator';

export class PortalRangeQuery {
  /** @example 2026-06-01 */
  @IsDateString({ strict: true })
  from: string;

  /** @example 2026-10-31 */
  @IsDateString({ strict: true })
  to: string;
}
