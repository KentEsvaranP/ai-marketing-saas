import {
  BadgeIndianRupee, Bot, ChartLine, Radar, Compass, Mail, Megaphone, PenLine, Search, ShieldCheck, Swords, Target, Telescope, Workflow,
  type LucideProps
} from "lucide-react";

const MAP = { BadgeIndianRupee, ChartLine, Radar, Compass, Mail, Megaphone, PenLine, Search, ShieldCheck, Swords, Target, Telescope, Workflow };

export function AgentIcon({ name, ...props }: { name: string } & LucideProps) {
  const C = MAP[name as keyof typeof MAP] ?? Bot;
  return <C aria-hidden {...props} />;
}
