/**
 * ANCHOR: layout_root
 * PURPOSE: Root layout for Next.js application with providers and global styles
 * Dependencies: react, next, types
 * CRITICAL:
 *   - Must include Suspense boundary for streaming
 *   - Must wrap with Toaster for notifications
 */

import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from '@/components/ui/toaster';
import { Suspense } from 'react';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'AI RAG Consultant',
  description: 'RAG system for conversational Q&A over uploaded documents',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <Suspense fallback={null}>
          {children}
        </Suspense>
        <Toaster />
      </body>
    </html>
  );
}