import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Space_Grotesk, Space_Mono } from "next/font/google";
import { AuthProvider } from "@/providers/auth-provider";
import { CallProvider } from "@/providers/call-provider";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider } from "@/providers/theme-provider";
import { UploadQueueProvider } from "@/providers/upload-queue-provider";
import { Toaster } from "@/components/ui/toaster";
import { UsageTracker } from "@/components/wellbeing/usage-tracker";
import { prefsBootScript } from "@/lib/prefs";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const spaceDisplay = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const spaceMono = Space_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Zynon",
  description: "Posts, people, and messages.",
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png", sizes: "1024x1024" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

const themeBootScript = `
(function () {
  try {
    var key = "zynon.theme";
    var stored = localStorage.getItem(key);
    var theme = stored === "light" || stored === "dark" ? stored : "dark";
    document.documentElement.setAttribute("data-theme", theme);
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "dark");
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${spaceDisplay.variable} ${spaceMono.variable} h-full`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript + prefsBootScript }} />
      </head>
      <body className="z-atmosphere min-h-full antialiased">
        <ThemeProvider>
          <QueryProvider>
            <AuthProvider>
              <CallProvider>
                <UploadQueueProvider>{children}</UploadQueueProvider>
                <UsageTracker />
              </CallProvider>
            </AuthProvider>
          </QueryProvider>
          <Toaster />
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
