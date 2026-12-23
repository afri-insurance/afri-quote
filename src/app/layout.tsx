import { Montserrat } from "next/font/google";
import { GoogleTagManager } from "@next/third-parties/google";
import "./globals.css";
import "flatpickr/dist/flatpickr.css";
import { SidebarProvider } from "@/context/SidebarContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { QueryProvider } from "@/components/providers/query-provider";
import { cn } from "@/lib/utils";

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

// Only accept a well-formed container ID such as "GTM-PGBMTCJ4".
const GTM_ID_PATTERN = /^GTM-[A-Z0-9]+$/;

// Returns the GTM container ID when configured (production only), otherwise null.
function getGtmId(): string | null {
  const id = process.env.NEXT_PUBLIC_GTM_ID;
  return id && GTM_ID_PATTERN.test(id) ? id : null;
}

const gtmId = getGtmId();

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className={cn("font-sans", montserrat.variable)}>
      {gtmId ? <GoogleTagManager gtmId={gtmId} /> : null}
      <body className={cn(montserrat.className, "dark:bg-gray-900")}>
        <ThemeProvider>
          <QueryProvider>
            <SidebarProvider>{children}</SidebarProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}