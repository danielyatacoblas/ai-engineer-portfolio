import type { ComponentType } from "react";
import type { Slug } from "@/lib/contract";
import AgentArenaDemo from "./agent-arena";
import AgentForgeDemo from "./agent-forge";
import BotGatewayDemo from "./bot-gateway";
import RagmarkDemo from "./ragmark";

/** Cada demo es un server component que lee sus datos de public/demos/<slug>/. */
export const DEMOS: Record<Slug, ComponentType> = {
  "agent-forge": AgentForgeDemo,
  ragmark: RagmarkDemo,
  "bot-gateway": BotGatewayDemo,
  "agent-arena": AgentArenaDemo,
};
