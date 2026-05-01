import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '二奢C2P私域顾问聊天记录分析系统',
  description: '二奢C2P私域顾问聊天记录分析系统 - 上传Excel，AI智能分析，生成专业报告',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
