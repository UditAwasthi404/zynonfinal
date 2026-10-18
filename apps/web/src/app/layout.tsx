import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { DM_Sans, JetBrains_Mono, Playfair_Display } from "next/font/google";
import { AuthProvider } from "@/providers/auth-provider";
import { CallProvider } from "@/providers/call-provider";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider } from "@/providers/theme-provider";
import { UploadQueueProvider } from "@/providers/upload-queue-provider";
import { Toaster } from "@/components/ui/toaster";
import { UsageTracker } from "@/components/wellbeing/usage-tracker";
import { prefsBootScript } from "@/lib/prefs";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const playfair = Playfair_Display({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Zynon",
  description: "Posts, people, and messages.",
};

const themeBootScript = `
(function () {
  try {
    var key = "zynon.theme";
    var stored = localStorage.getItem(key);
    var theme = stored === "light" || stored === "dark" ? stored : "light";
    document.documentElement.setAttribute("data-theme", theme);
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "light");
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
      className={`${dmSans.variable} ${playfair.variable} ${mono.variable} h-full`}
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
