import React, { Suspense } from 'react';
import { StageBar } from '../../components/stage/StageBar';

export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<div className="h-14" />}>
        <StageBar />
      </Suspense>
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </>
  );
}
