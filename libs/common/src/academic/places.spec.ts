/**
 * Unit tests of the branch helpers: a missing branch is fine for "in use", an inactive one isn't.
 */
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { fake, ORG, BRANCH } from '../testing/fakes';
import type { AcademicClient } from '../clients/academic.client';
import { assertBranchInUse, findBranch } from './places';

describe('places', () => {
  const academic = fake<AcademicClient>();

  it('findBranch asks the Academic service', async () => {
    academic.branch.mockResolvedValue({ id: BRANCH, name: 'Main' } as never);
    await expect(findBranch(academic, ORG, BRANCH)).resolves.toMatchObject({ name: 'Main' });
    expect(academic.branch).toHaveBeenCalledWith(ORG, BRANCH);
  });

  it('accepts an active branch', async () => {
    academic.branch.mockResolvedValue({ status: 'ACTIVE', name: 'Main' } as never);
    await expect(assertBranchInUse(academic, ORG, BRANCH)).resolves.toBeUndefined();
  });

  it('refuses an inactive branch', async () => {
    academic.branch.mockResolvedValue({ status: 'INACTIVE', name: 'Old' } as never);
    await expect(assertBranchInUse(academic, ORG, BRANCH)).rejects.toThrow(BadRequestException);
  });

  it('leaves a missing branch to the caller, passes on other errors', async () => {
    academic.branch.mockRejectedValue(new NotFoundException());
    await expect(assertBranchInUse(academic, ORG, BRANCH)).resolves.toBeUndefined();
    academic.branch.mockRejectedValue(new Error('down'));
    await expect(assertBranchInUse(academic, ORG, BRANCH)).rejects.toThrow('down');
  });
});
