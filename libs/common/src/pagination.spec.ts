/**
 * Unit tests of page / pageSize handling.
 */
import { paginated, PaginationQuery, toSkipTake } from './pagination';

describe('pagination', () => {
  it('turns a page into skip / take and wraps a page of results', () => {
    const query = Object.assign(new PaginationQuery(), { page: 3, pageSize: 10 });
    expect(toSkipTake(query)).toEqual({ skip: 20, take: 10 });
    expect(paginated(['a'], 21, query)).toEqual({ items: ['a'], total: 21, page: 3, pageSize: 10 });
  });

  it('starts at page 1 with 20 rows', () => {
    expect(toSkipTake(new PaginationQuery())).toEqual({ skip: 0, take: 20 });
  });
});
