'use client';

import NextTopLoader from 'nextjs-toploader';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { ThemeProvider } from './theme';
import { Toaster } from '@/components/ui/sonner';

export const Providers = ({ children }: { children: React.ReactNode }) => {
  return (
    <ThemeProvider>
      <NuqsAdapter>
        <NextTopLoader
          color="linear-gradient(to right, #003087, #fe5000)"
          initialPosition={0.08}
          crawlSpeed={200}
          height={3}
          crawl={true}
          showSpinner={false}
          easing="ease"
          speed={600}
          zIndex={1600}
          showAtBottom={false}
        />
        {children}
        <Toaster richColors position="top-right" />
      </NuqsAdapter>
    </ThemeProvider>
  );
};
