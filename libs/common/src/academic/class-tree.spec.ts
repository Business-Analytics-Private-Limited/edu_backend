/**
 * Unit tests of the class tree: paths, labels without hidden levels, children in order.
 */
import { ClassTree, byOrder, type ClassNode } from './class-tree';

const node = (id: string, parentId: string | null, level: number, extra: Partial<ClassNode> = {}) =>
  ({
    id,
    parentId,
    branchId: null,
    level,
    name: id.toUpperCase(),
    code: id,
    sortOrder: 0,
    isActive: true,
    placeholder: false,
    ...extra,
  }) as ClassNode;

const tree = new ClassTree<ClassNode>([
  node('junior', null, 1),
  node('mpc', 'junior', 2),
  node('whole', 'mpc', 3, { placeholder: true }),
  node('b', 'whole', 4, { sortOrder: 2 }),
  node('a', 'whole', 4, { sortOrder: 1 }),
]);

describe('ClassTree', () => {
  it('finds a class and its path from the top', () => {
    expect(tree.get('mpc')?.name).toBe('MPC');
    expect(tree.get('nope')).toBeUndefined();
    expect(tree.path('a').map((c) => c.id)).toEqual(['junior', 'mpc', 'whole', 'a']);
    expect(tree.path('nope')).toEqual([]);
  });

  it('labels a class without hidden "whole course" levels', () => {
    expect(tree.label('a')).toBe('JUNIOR › MPC › A');
    expect(tree.label('nope')).toBe('');
  });

  it('lists children in their order and everything below a class', () => {
    expect(tree.children('whole').map((c) => c.id)).toEqual(['a', 'b']);
    expect(tree.children('a')).toEqual([]);
    expect(tree.below('mpc')).toEqual(['mpc', 'whole', 'a', 'b']);
  });

  it('finds the class at a level on the way up', () => {
    expect(tree.atLevel('b', 2)?.id).toBe('mpc');
    expect(tree.atLevel('b', 9)).toBeUndefined();
  });

  it('orders by sort order, then name', () => {
    expect(byOrder({ sortOrder: 1, name: 'B' }, { sortOrder: 2, name: 'A' })).toBeLessThan(0);
    expect(byOrder({ sortOrder: 1, name: 'B' }, { sortOrder: 1, name: 'A' })).toBeGreaterThan(0);
  });
});
