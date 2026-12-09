import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Toaster } from 'sonner';
import NotifyProvider from './components/NotifyProvider';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Hope ERP',
  description: 'All-in-one Enterprise Resource Planning System',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-slate-950 text-slate-100 antialiased`}>
  <NotifyProvider>
    {children}
  </NotifyProvider>
  <Toaster position="top-right" theme="dark" richColors />
</body>
    </html>
  );
}