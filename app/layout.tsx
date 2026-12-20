import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lucas & Maria Clara · Nosso casamento",
  description: "Convidados, fornecedores e orçamento do casamento com acesso restrito.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
