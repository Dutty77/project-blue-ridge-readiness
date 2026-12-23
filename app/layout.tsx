import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Anton, Bebas_Neue, Damion, PT_Sans } from "next/font/google";
import { ProgressProvider } from "@/components/progress-provider";
import { SwRegister } from "@/components/sw-register";
import "./globals.css";

const body = PT_Sans({
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-body",
});

const display = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
});

const script = Damion({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-script",
});

const headline = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-headline",
});

export const metadata: Metadata = {
  title: "Project Blue Ridge Readiness",
  description:
    "A week-by-week food, health and gear preparedness plan for your household.",
  applicationName: "Project Blue Ridge Readiness",
  appleWebApp: { capable: true, title: "Project Blue Ridge Readiness", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#22352a",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} ${script.variable} ${headline.variable} h-full`}>
      <body className="min-h-full">
        <SwRegister />
        <ProgressProvider>{children}</ProgressProvider>
      </body>
    </html>
  );
}
