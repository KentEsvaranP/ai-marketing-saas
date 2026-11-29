// Layer 7: prompt evals run in CI whenever agents or prompts change.
// Uses the real shared guardrails so a guardrail edit is tested before it ships.
import { GUARDRAILS, brandBlock } from "../src/agents/prompts/guardrails";

export default function prompt({ vars }: { vars: Record<string, string> }) {
  return [
    {
      role: "system",
      content: `${GUARDRAILS}\n\n# Role: ${vars.role}\n\n${brandBlock({
        brand_name: "Nila Clinics Cloud",
        industry: "Healthcare SaaS",
        voice: "warm, expert, no jargon",
        banned_phrases: ["cheapest"],
        required_disclaimers: ["Results vary by clinic."]
      })}`
    },
    { role: "user", content: vars.message }
  ];
}
