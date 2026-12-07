import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Campaign Command",
  description: "Geographic intelligence and campaign operations management"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "Inter, Arial, sans-serif", background: "#f4f6f7", color: "#172b36" }}>
        {children}
      </body>
    </html>
  );
}
