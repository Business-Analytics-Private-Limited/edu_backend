/**
 * The academic structure as a tree (libs/common/src/academic/class-tree.ts), loaded from this
 * service's own database:
 *   const tree = await loadClassTree(db, organizationId);
 */
import type { Class } from '@eduplatform/prisma-academic';
import { byOrder, ClassTree } from '@app/common/academic/class-tree';
import type { Db } from '../../prisma/prisma.service';

export { byOrder, ClassTree };

export async function loadClassTree(db: Db, organizationId: string): Promise<ClassTree<Class>> {
  return new ClassTree(await db.class.findMany({ where: { organizationId } }));
}
