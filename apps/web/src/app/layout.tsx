import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Geist, Geist_Mono, Inter, Pacifico, Playfair_Display } from "next/font/google";
import { AuthProvider } from "@/providers/auth-provider";
import { CallProvider } from "@/providers/call-provider";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider } from "@/providers/theme-provider";
import { UploadQueueProvider } from "@/providers/upload-queue-provider";
import { Toaster } from "@/components/ui/toaster";
import { UsageTracker } from "@/components/wellbeing/usage-tracker";
import { prefsBootScript } from "@/lib/prefs";
import "./globals.css";

// "Soft Studio" type pairing: Inter for UI/body text (excellent small-size
// legibility), Geist for display headings, Geist Mono for counters/code.
const spaceGrotesk = Inter({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const spaceDisplay = Geist({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const spaceMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "600"],
});

// Story text fonts: loaded as webfonts so "Neon" and "Serif" look the same
// on every OS instead of falling back to whatever script font is installed.
const storyScript = Pacifico({
  variable: "--font-story-script",
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
});

const storySerif = Playfair_Display({
  variable: "--font-story-serif",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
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
      className={`${spaceGrotesk.variable} ${spaceDisplay.variable} ${spaceMono.variable} ${storyScript.variable} ${storySerif.variable} h-full`}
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
