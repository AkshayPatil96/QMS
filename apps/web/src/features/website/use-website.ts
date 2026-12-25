import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LiveSite, SiteContent, Website } from '@qms/types';
import { siteContentSchema } from '@qms/validation';
import { api, ApiError } from '@/lib/api';

export const websitePath = (organizationId: string) =>
  `/organizations/${organizationId}/website`;

/** A clinic's website, its preview and every change to it. */
export function useWebsite(organizationId: string) {
  const path = websitePath(organizationId);
  const key = ['data', path];
  const client = useQueryClient();
  const website = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api<{ website: Website | null }>(path, { signal }),
    // A refresh during editing would hide that a colleague changed the site.
    // The API refuses to save over a newer draft instead.
    staleTime: Infinity,
    refetchOnMount: 'always',
  });
  const preview = useQuery({
    queryKey: ['data', `${path}/preview`],
    queryFn: ({ signal }) => api<LiveSite>(`${path}/preview`, { signal }),
  });

  const change = useMutation({
    // One at a time, each starting from the result of the one before.
    scope: { id: path },
    mutationFn: async (send: (website: Website) => Promise<Website>) => {
      const current = client.getQueryData<{ website: Website | null }>(key);
      if (!current?.website) throw new ApiError(404, 'Reload the page.');
      return send(current.website);
    },
    onSuccess: (next) => show(next),
  });
  async function show(next: Website) {
    await client.cancelQueries({ queryKey: key, exact: true });
    client.setQueryData(key, { website: next });
    // The preview, the checks and the history.
    void client.invalidateQueries({
      predicate: ({ queryKey }) => String(queryKey[1]).startsWith(`${path}/`),
    });
  }

  return {
    website,
    preview,
    show,
    saving: change.isPending,
    save: (edit: (content: SiteContent) => SiteContent) =>
      change.mutateAsync(async ({ draft, updatedAt }) => {
        const content = edit(draft);
        const problem = siteContentSchema.safeParse(content).error?.issues[0];
        if (problem) throw new ApiError(400, problem.message);
        return api<Website>(`${path}/draft`, {
          method: 'PUT',
          body: { content, updatedAt },
        });
      }),
    /** Publishes, takes offline or restores, based on the draft on screen. */
    send: (action: string, body?: object) =>
      change.mutateAsync(({ updatedAt }) =>
        api<Website>(`${path}/${action}`, {
          method: 'POST',
          body: { ...body, updatedAt },
        }),
      ),
  };
}
export type WebsiteEditor = ReturnType<typeof useWebsite>;
