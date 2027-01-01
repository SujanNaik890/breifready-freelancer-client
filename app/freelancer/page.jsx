import Portal from "../portal";
import { getChatGPTUser } from "../chatgpt-auth";
export const dynamic = "force-dynamic";
export default async function Account() {
  const u = await getChatGPTUser();
  return <Portal role="Freelancer" provider={{ name: u?.displayName }} />;
}
