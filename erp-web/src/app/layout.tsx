import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ToastViewport } from "@/components/ui/toast";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import { StoreProvider } from "@/store/store-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: APP_NAME,
    template: `%s · ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
};

const themeInitScript = `(function(){try{var t=window.localStorage.getItem("erp.theme");var d=t==="dark"||(!t&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d){document.documentElement.setAttribute("data-theme","dark");}}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script
          // Runs before paint so the saved or system theme never flashes.
          // biome-ignore lint/security/noDangerouslySetInnerHtml: local theme bootstrap only
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
      </head>
      <body>
        <StoreProvider>
          {children}
          <ToastViewport />
        </StoreProvider>
      </body>
    </html>
  );
}
