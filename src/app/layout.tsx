import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CloakRoute BNB | Nym Mixnet Privacy Operations for BSC Testnet",
  description:
    "Mixnet-routed BNB Smart Chain Testnet operations cockpit with an anti-bypass IP kill-switch and automated Nym Routing Report generator.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
