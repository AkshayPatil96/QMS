'use client';

import type { SiteLanguage, SitePage } from '@qms/types';
import { homeTierPages } from '@qms/validation';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/dialog';
import { Switch } from '@/components/kit';
import { ErrorNotice } from '@/components/ui';
import { LanguageTabs, TextField } from './fields';
import { isAddedPage } from './site-draft';

/** A page's title, description and address, or a new page. */
export function PageForm({
  page,
  languages,
  startIn,
  onSave,
  onClose,
}: {
  page: SitePage | null;
  languages: SiteLanguage[];
  startIn: SiteLanguage;
  onSave: (page: Omit<SitePage, 'id' | 'sections'>) => Promise<unknown>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(page?.title ?? {});
  const [description, setDescription] = useState(page?.description);
  const [slug, setSlug] = useState(page?.slug ?? '');
  const [hidden, setHidden] = useState(!!page?.hidden);
  const [lang, setLang] = useState(page ? startIn : 'en');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    setSaving(true);
    try {
      await onSave({ title, description, slug: slug.trim(), hidden });
      onClose();
    } catch (caught) {
      setError(caught);
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={page ? 'Page settings' : 'Add a page'}
      description={
        page ? undefined : 'For example Insurance, Vaccination or Careers.'
      }
      drawer
      onClose={onClose}
    >
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <LanguageTabs
          label="Language to edit"
          languages={languages}
          lang={lang}
          onChange={setLang}
        />
        <TextField
          label="Title"
          value={title}
          lang={lang}
          max={80}
          required
          hint={
            page?.id === 'home'
              ? 'Shown in the menu.'
              : 'Shown in the menu and at the top of the page.'
          }
          onChange={setTitle}
        />
        <TextField
          label="Description for Google"
          value={description}
          lang={lang}
          max={300}
          rows={3}
          hint="Optional. One or two sentences about this page."
          onChange={setDescription}
        />
        {page && isAddedPage(page) && (
          <div className="field">
            <label htmlFor="page-address">Address</label>
            <div className="input-group">
              <span className="addon">/</span>
              <input
                id="page-address"
                className="input"
                value={slug}
                maxLength={60}
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                title="Small letters, digits and dashes"
                aria-describedby="page-address-hint"
                onChange={(event) => setSlug(event.target.value)}
              />
            </div>
            <p className="field-hint" id="page-address-hint">
              Links to the old address stop working when you change it.
            </p>
          </div>
        )}
        {page && !homeTierPages.includes(page.id) && (
          <Switch
            label="Show this page on the website"
            checked={!hidden}
            onChange={(shown) => setHidden(!shown)}
          />
        )}
        {error != null && <ErrorNotice error={error} />}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : page ? 'Save to draft' : 'Add page'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
