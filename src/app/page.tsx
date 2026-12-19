import OpsQueueClient from "@/components/OpsQueueClient";
import { listAgentsWithLoad, listRequests } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialAgents = listAgentsWithLoad();
  const initialRequests = listRequests();

  return (
    <OpsQueueClient
      initialAgents={initialAgents}
      initialRequests={initialRequests}
    />
  );
}
