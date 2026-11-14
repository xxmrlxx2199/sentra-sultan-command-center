import type { Metadata } from "next";
import { Inter_Tight, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Command Center Humas | Kantah Kota Tangerang Selatan",
  description:
    "Pusat kendali pemantauan isu pertanahan, radar media, media sosial resmi, dan audit sentimen publik Kantor Pertanahan Kota Tangerang Selatan (ATR/BPN).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${interTight.variable} ${jetbrainsMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full flex flex-col bg-[#222124] text-[#f4f4f6] selection:bg-white selection:text-[#222124]">
        {children}
      </body>
    </html>
  );
}
