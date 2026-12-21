import { redirect } from 'next/navigation';

// The agents package (Open-Poe-AI) links back to `/agents` from the create
// and edit screens and after saving/deleting an agent. In this app the agent
// list lives in the studio shell, so send those links there instead of 404ing.
export default function AgentsIndex() {
  redirect('/studio/agents');
}
