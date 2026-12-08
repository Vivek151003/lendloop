import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import ConvexClientProvider from "@/components/ConvexClientProvider";
import "./globals.css";

const sans = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const viewport: Viewport = { themeColor: "#0a1410" };

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don't.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
      <body>
        <ClerkProvider appearance={{ variables: { colorPrimary: "#ff5a1f", colorPrimaryForeground: "#12201a", colorBackground: "#13201a", colorForeground: "#eaf0e8", colorMutedForeground: "#b7c4bb", colorInput: "#1c2d25", colorInputForeground: "#eaf0e8", borderRadius: "0.5rem" } }}>
          <ConvexClientProvider>{children}</ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
