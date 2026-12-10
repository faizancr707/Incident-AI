import type { Request, Response, RequestHandler } from "express";
export function route(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req,res,next) => { handler(req,res).catch(next); };
}
