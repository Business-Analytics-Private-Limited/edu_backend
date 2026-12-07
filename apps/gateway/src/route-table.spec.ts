/**
 * Unit tests of the gateway's route table: routes read from Swagger documents, the most
 * specific match wins, and two services may not answer the same route.
 */
import {
  assertNoClashes,
  findAnyService,
  findRoute,
  routesOf,
  templateToPattern,
} from './route-table';

const students = routesOf('students', {
  paths: {
    '/api/v1/students': { get: {}, post: {}, parameters: [] },
    '/api/v1/students/{id}': { get: {}, patch: {}, delete: {} },
    '/api/v1/students/import': { post: {} },
  },
});

describe('route table', () => {
  it('reads one route per method, skipping what is not a method', () => {
    expect(students.map((r) => `${r.method} ${r.template}`)).toEqual([
      'GET /api/v1/students',
      'POST /api/v1/students',
      'GET /api/v1/students/{id}',
      'PATCH /api/v1/students/{id}',
      'DELETE /api/v1/students/{id}',
      'POST /api/v1/students/import',
    ]);
    expect(routesOf('audit', {})).toEqual([]);
  });

  it('turns a template into a pattern for one path part per parameter', () => {
    const pattern = templateToPattern('/api/v1/students/{id}/documents/{docId}');
    expect(pattern.test('/api/v1/students/1/documents/2')).toBe(true);
    expect(pattern.test('/api/v1/students/1/documents/2/')).toBe(true);
    expect(pattern.test('/api/v1/students/1/2/documents/3')).toBe(false);
    expect(templateToPattern('/a.b').test('/aXb')).toBe(false);
  });

  it('prefers the route with more fixed parts; HEAD is GET', () => {
    const routes = [
      ...students,
      ...routesOf('students', { paths: { '/api/v1/students/{id}/x': { head: {} } } }),
    ];
    expect(findRoute(routes, 'post', '/api/v1/students/import')?.template).toBe(
      '/api/v1/students/import',
    );
    expect(findRoute(routes, 'HEAD', '/api/v1/students/abc')?.template).toBe(
      '/api/v1/students/{id}',
    );
    expect(findRoute(routes, 'PUT', '/api/v1/students')).toBeUndefined();
    expect(findAnyService(routes, '/api/v1/students/abc')).toBe('students');
    expect(findAnyService(routes, '/nothing')).toBeUndefined();
  });

  it('refuses two services answering the same route, allows one service twice', () => {
    const other = routesOf('academic', { paths: { '/api/v1/students/{studentId}': { get: {} } } });
    expect(() => assertNoClashes([...students, ...other])).toThrow(
      'GET /api/v1/students/{} is offered by both students and academic',
    );
    expect(() => assertNoClashes([...students, ...students])).not.toThrow();
  });
});
