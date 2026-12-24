/**
 * The API playground at http://localhost:3000/api/playground: every endpoint in the order of
 * use, with recorded answers, and a live mode that calls this gateway. The page is made of three
 * files of docs/api (playground-data.json comes from scripts/api-collection.mjs).
 */
import { join } from 'node:path';
import type { NextFunction, Request, Response } from 'express';

/** Address -> file. The page asks for the other two next to its own address. */
const FILES: Record<string, string> = {
  '/api/playground': 'playground.html',
  '/api/playground.js': 'playground.js',
  '/api/playground-data.json': 'playground-data.json',
};

export function playground(folder = join(process.cwd(), 'docs', 'api')) {
  return (req: Request, res: Response, next: NextFunction) => {
    const file = Object.hasOwn(FILES, req.path) ? FILES[req.path] : undefined;
    if (!file || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
    res.sendFile(file, { root: folder }, (error) => {
      if (error) next(error);
    });
  };
}
