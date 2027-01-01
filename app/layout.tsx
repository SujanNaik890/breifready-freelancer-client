import "./globals.css";
export const metadata = {
  title: "BriefReady • Workspace",
  description:
    "Review project requests, agree on scope and track deliveries in your own language.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
