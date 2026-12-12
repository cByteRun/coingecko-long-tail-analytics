import { app } from '../server/app.ts';

/** Vercel function: Web-standard handlers that hand every /api request to the Hono app. */
export const config = { maxDuration: 300 };
const handler = (request: Request) => app.fetch(request);
export const GET = handler;
export const POST = handler;
