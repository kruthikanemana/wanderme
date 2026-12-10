// Vercel serverless function: POST /api/journey-from-voice
// Set ANTHROPIC_API_KEY in Vercel > Project > Settings > Environment Variables.
// Optional: WANDERME_STORY_MODEL to use a different Claude model.
import { handleVoiceRequest } from '../server/journey-from-voice.js';

export async function POST(request: Request): Promise<Response> {
  return handleVoiceRequest(request, process.env);
}
