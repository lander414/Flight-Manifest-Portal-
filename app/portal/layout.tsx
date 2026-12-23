import React from 'react';
import { PortalShell } from '@/components/layouts/portal/portal-shell';

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell>{children}</PortalShell>;
}
