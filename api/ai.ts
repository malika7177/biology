import type { IncomingMessage, ServerResponse } from "node:http";
import { handleAI } from "../src/server/ai.js";

type VercelRequest = IncomingMessage & { body?: unknown };
type VercelResponse = ServerResponse & { status: (code:number)=>VercelResponse; json:(data:unknown)=>void };

export default async function handler(req:VercelRequest,res:VercelResponse) {
  if(req.method!=="POST") return res.status(405).json({error:"Метод не поддерживается."});
  const result=await handleAI((req.body??{}) as {question?:unknown;context?:unknown;title?:unknown});
  return res.status(result.status).json(result.body);
}
