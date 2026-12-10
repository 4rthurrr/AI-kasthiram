import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ReliefKitProvider } from "@/components/providers/ReliefKitProvider";
import { AppShell } from "@/components/layout/AppShell";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ReliefKit AI — Google Gemini Humanitarian Resource Allocation",
  description:
    "Every donation. Where it matters. Agentic humanitarian resource allocation and adaptive relief kit assembly powered by Google Gemini, deterministic optimization, and Supabase.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrains.variable}`}>
      <body className="antialiased">
        <ReliefKitProvider>
          <AppShell>{children}</AppShell>
        </ReliefKitProvider>
      </body>
    </html>
  );
}
