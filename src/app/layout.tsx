import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MarketPilot AI: your 12-agent marketing team", template: "%s · MarketPilot AI" },
  description: "Strategy, research, SEO, content, social, ads, email, leads, analytics, automation and compliance, run by specialist AI agents.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000")
};

// Layer 1: responsive on every device; respects notches and safe areas.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#3b54e6"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // <html lang="en">
    //   <body className="min-h-dvh">{children}</body>
    // </html>
  <html lang="en" suppressHydrationWarning>
    <body className="min-h-dvh" suppressHydrationWarning>{children}</body>
  </html>    
  );
}
