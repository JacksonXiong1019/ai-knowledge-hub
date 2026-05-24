import "./globals.css";

export const metadata = {
  title: "AI 知识库管理平台",
  description: "基于 Next.js 的企业 AI 知识库管理平台 Demo"
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
