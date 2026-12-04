/**
 * Branches in use (ADR-0026, ADR-0030), for the services other than Academic, which keeps the
 * branches. A closed (INACTIVE) branch keeps its records, which can still be read, but nothing
 * NEW may happen there. Every service that starts new work at a branch checks it first:
 *
 *   const branch = await findBranch(this.academic, organizationId, dto.branchId);   // 404
 *   await assertBranchInUse(this.academic, organizationId, branch.id);              // 400
 */
import { BadRequestException, HttpException } from '@nestjs/common';
import type { AcademicClient, BranchInfo } from '../clients/academic.client';

/** The branch, or 404 "Branch not found" if it isn't the organization's. */
export function findBranch(
  academic: AcademicClient,
  organizationId: string,
  branchId: string,
): Promise<BranchInfo> {
  return academic.branch(organizationId, branchId);
}

/** Refuses new work at a closed branch. A branch that doesn't exist is the caller's to report. */
export async function assertBranchInUse(
  academic: AcademicClient,
  organizationId: string,
  branchId: string,
): Promise<void> {
  let branch: BranchInfo;
  try {
    branch = await academic.branch(organizationId, branchId);
  } catch (error) {
    if (error instanceof HttpException && error.getStatus() === 404) return;
    throw error;
  }
  if (branch.status !== 'ACTIVE') {
    throw new BadRequestException(
      `Branch ${branch.name} is inactive; EduPlatform can activate it again`,
    );
  }
}
