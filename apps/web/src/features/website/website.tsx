'use client';

import { Globe } from 'lucide-react';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeading,
} from '@/components/ui';
import { useWorkspace } from '@/features/auth/workspace';
import { canManage } from '@/lib/presentation';
import { ChooseDesign } from './designs';
import { WebsiteEditor } from './editor';
import { useWebsite } from './use-website';

export function WebsiteScreen() {
  const { membership } = useWorkspace();
  // The API refuses everyone else, and the app would take that as lost access.
  if (!canManage(membership.role))
    return (
      <section className="card">
        <EmptyState
          icon={Globe}
          title="Your owner or administrator edits the website"
        />
      </section>
    );
  return (
    <ManagedWebsite
      organizationId={membership.organization.id}
      paused={membership.plan.state === 'PAUSED'}
    />
  );
}

function ManagedWebsite({
  organizationId,
  paused,
}: {
  organizationId: string;
  paused: boolean;
}) {
  const editor = useWebsite(organizationId);
  const { website, preview } = editor;
  const failed = [website, preview].find(
    ({ isError, data }) => isError && !data,
  );
  if (failed)
    return (
      <>
        <PageHeading title="Website" />
        <ErrorState error={failed.error} retry={() => void failed.refetch()} />
      </>
    );
  if (!website.data || !preview.data)
    return <LoadingState label="Loading your website…" />;
  if (!website.data.website)
    return (
      <ChooseDesign
        organizationId={organizationId}
        site={preview.data}
        onCreated={(created) => void editor.show(created)}
      />
    );
  return (
    <WebsiteEditor
      editor={editor}
      website={website.data.website}
      site={preview.data}
      organizationId={organizationId}
      paused={paused}
    />
  );
}
