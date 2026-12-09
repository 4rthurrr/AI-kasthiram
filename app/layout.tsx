import type { Metadata } from "next";
import "./globals.css";
import { ReliefKitProvider } from "@/components/providers/ReliefKitProvider";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "ReliefKit AI — Agentic Humanitarian Resource Allocation",
  description:
    "Every donation. Where it matters. Agentic humanitarian resource allocation and adaptive relief kit assembly powered by Google Gemini, deterministic optimization, and Supabase.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <ReliefKitProvider>
          <AppShell>{children}</AppShell>
        </ReliefKitProvider>
      </body>
    </html>
  );
}
