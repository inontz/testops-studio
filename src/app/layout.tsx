import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { TourProvider } from "@/components/tour";
import { AppShell } from "@/components/shell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TestOps Studio",
  description:
    "Open-source testing platform — build workflows, schedule task jobs for web, app and API testing tools.",
};

// lock the viewport at 100% so the layout always fits the screen — no pinch zoom,
// and the sticky navbar never scrolls away on mobile
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const themeInit = `try{(function(){var s=localStorage.theme;if(!s)s=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.classList.toggle("dark",s==="dark");document.documentElement.dataset.theme=s;})()}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        {/* apply saved theme before first paint — avoids a white flash in dark mode */}
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />

        <StoreProvider>
          <TourProvider>
            <AppShell>{children}</AppShell>
          </TourProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
