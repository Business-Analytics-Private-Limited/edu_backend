/**
 * Request bodies for the parent and student portal.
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
