import { notFound } from "next/navigation";
import { agentCard } from "@/agents/catalog";
import { AgentWorkspace } from "@/components/AgentWorkspace";

export default async function AgentPage({ params }: { params: Promise<{ agent: string }> }) {
  const { agent } = await params;
  const card = agentCard(agent);
  if (!card) return notFound();
  return <AgentWorkspace agentId={card.id} />;
}
