// Vercel serverless function: POST /api/landing-from-prompt
// Set ANTHROPIC_API_KEY in Vercel > Project > Settings > Environment Variables.
// Optional: WANDERME_LANDING_MODEL to use a different Claude model.
import { handleLandingRequest } from '../server/landing-from-prompt.js';

export async function POST(request: Request): Promise<Response> {
  return handleLandingRequest(request, process.env);
}
