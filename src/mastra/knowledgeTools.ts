import { createSearchKnowledgeTool } from "@/src/knowledge/tools/searchKnowledgeTool";
import { getKnowledge } from "@/src/knowledge/container";
import { coraConfig } from "@/src/config/cora";

/** Public assistant: church-wide knowledge. */
export const searchChurchKnowledgeTool = createSearchKnowledgeTool(
  getKnowledge().retriever,
  `Search the ${coraConfig.orgName} knowledge base (about the church, leaders, ministries, events, programmes, schedules, locations, contact details, sermons) for information relevant to the question. Use this whenever the question could relate to the church or its events; skip it for general-knowledge questions unrelated to ${coraConfig.orgName}.`
);

/** Operator console: same knowledge, framed for the live event. */
export const searchEventKnowledgeTool = createSearchKnowledgeTool(
  getKnowledge().retriever,
  `Search the knowledge base for ${coraConfig.eventName} and ${coraConfig.orgName} (schedule, speakers, sessions, venue, logistics, church information). Use this whenever the question could relate to the event or the church; skip it for unrelated general-knowledge questions.`
);
