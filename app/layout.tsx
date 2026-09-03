import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../node_modules/@douyinfe/semi-ui/dist/css/semi.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI 知识库管理平台",
  description: "基于 Next.js 的企业 AI 知识库管理平台 Demo",
  icons: {
    icon: "/brand-mark.svg",
    shortcut: "/brand-mark.svg",
    apple: "/brand-mark.svg"
  }
};

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
