'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { AppSidebar } from '../layout/AppSidebar';
import { TopHeaderLiveBar } from '../layout/TopHeaderLiveBar';
import { DonationQRBadge } from '../layout/DonationQRBadge';

/** Studio navigation everywhere, except game screens which get the whole viewport. */
export function AppChrome({ children }: { children: React.ReactNode }) {
  const isStage = usePathname().startsWith('/play');
  if (isStage) return <div className="flex-1 min-w-0 min-h-screen flex flex-col">{children}</div>;

  return (
    <>
      <AppSidebar />
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopHeaderLiveBar />
        <main className="flex-1 w-full p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
      <DonationQRBadge />
    </>
  );
}
