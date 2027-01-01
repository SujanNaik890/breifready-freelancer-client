import Portal from "../portal";
import {
  getChatGPTUser,
  chatGPTSignInPath,
  chatGPTSignOutPath,
} from "../chatgpt-auth";
export const dynamic = "force-dynamic";
export default async function Account() {
  const u = await getChatGPTUser();
  return (
    <Portal
      role="Freelancer"
      provider={{
        name:
          u?.displayName ||
          (process.env.NODE_ENV === "development" ? "Local preview" : null),
        signIn: chatGPTSignInPath("/freelancer"),
        signOut: chatGPTSignOutPath("/"),
      }}
    />
  );
}
