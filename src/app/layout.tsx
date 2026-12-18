import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import NavBar from "@/components/NavBar";
import ServiceWorker from "@/components/ServiceWorker";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#0c0a09",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Survivor Fantasy Draft",
  description: "Draft real Survivor castaways with your league and track rosters all season.",
  applicationName: "Survivor Draft",
  appleWebApp: {
    capable: true,
    title: "Survivor Draft",
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-stone-100 text-stone-900">
        <NavBar />
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6 sm:py-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {children}
        </main>
        <ServiceWorker />
      </body>
    </html>
  );
}
