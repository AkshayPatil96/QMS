'use client';

import type {
  LiveSite,
  SiteContent,
  SiteDesign,
  SitePalette,
  SitePictures,
  Website,
} from '@qms/types';
import { siteLanguages, sitePalettes, sitePictures } from '@qms/validation';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { Dialog } from '@/components/dialog';
import { ErrorNotice, PageHeading } from '@/components/ui';
import { api } from '@/lib/api';
import { languageNames } from '@/lib/clinic-text';
import { designPalettes } from '@/lib/site-look';
import { SitePreview } from './preview';
import { setLanguage } from './site-draft';
import { websitePath } from './use-website';

const designs: { design: SiteDesign; name: string; text: string }[] = [
  {
    design: 'sunrise',
    name: 'Sunrise',
    text: 'Friendly and rounded, with a drawn scene.',
  },
  {
    design: 'signboard',
    name: 'Signboard',
    text: 'Bold and direct, like the board outside a clinic.',
  },
  {
    design: 'letterhead',
    name: 'Letterhead',
    text: 'Calm and formal, like a doctor’s letterhead.',
  },
];

const paletteNames: Record<SitePalette, string> = {
  teal: 'Teal',
  blue: 'Blue',
  plum: 'Plum',
  marigold: 'Marigold',
  brand: 'Your brand colour',
};
const pictureNames: Record<SitePictures, string> = {
  general: 'General clinic',
  dental: 'Dental',
  physiotherapy: 'Physiotherapy',
  ayurveda: 'Ayurveda',
  laboratory: 'Laboratory',
};

const withDesign = (site: LiveSite, design: SiteDesign): LiveSite => ({
  ...site,
  content: { ...site.content, design },
});

function DesignCard({
  name,
  text,
  site,
  busy,
  disabled,
  onChoose,
}: {
  name: string;
  text: string;
  site: LiveSite;
  busy: boolean;
  disabled: boolean;
  onChoose: () => void;
}) {
  return (
    <section className="card">
      {/* A picture of the design: nothing inside can be used. */}
      <div className="site-thumbnail" inert>
        <SitePreview
          site={site}
          lang="en"
          path={[]}
          width={1280}
          title={`${name} design`}
        />
      </div>
      <div className="card-body stack-small">
        <h2>{name}</h2>
        <p className="muted">{text}</p>
        <button
          type="button"
          className="btn btn-primary"
          disabled={disabled}
          onClick={onChoose}
        >
          {busy ? 'Creating…' : `Use ${name}`}
        </button>
      </div>
    </section>
  );
}

/** The first visit: the three designs, filled in with the clinic's own data. */
export function ChooseDesign({
  organizationId,
  site,
  onCreated,
}: {
  organizationId: string;
  site: LiveSite;
  onCreated: (website: Website) => void;
}) {
  const create = useMutation({
    mutationFn: (design: SiteDesign) =>
      api<Website>(websitePath(organizationId), {
        method: 'POST',
        body: { design },
      }),
    onSuccess: onCreated,
  });
  const samples = useMemo(
    () =>
      designs.map((item) => ({ ...item, site: withDesign(site, item.design) })),
    [site],
  );
  return (
    <>
      <PageHeading
        title="Choose a design for your website"
        description="Each one already shows your own clinic. You can change the design later and keep your text. Nobody sees the website until you publish it."
      />
      {create.isError && <ErrorNotice error={create.error} />}
      <div className="site-designs">
        {samples.map(({ design, ...sample }) => (
          <DesignCard
            key={design}
            {...sample}
            busy={create.isPending && create.variables === design}
            disabled={create.isPending || create.isSuccess}
            onChoose={() => create.mutate(design)}
          />
        ))}
      </div>
    </>
  );
}

export function LookForm({
  content,
  brandColor,
  organizationId,
  onSave,
  onClose,
}: {
  content: SiteContent;
  brandColor: string | null;
  organizationId: string;
  onSave: (edit: (content: SiteContent) => SiteContent) => Promise<unknown>;
  onClose: () => void;
}) {
  const [look, setLook] = useState(content);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();
  const picturesId = useId();
  const palettes = designPalettes[look.design];
  const palette =
    look.palette === 'brand' && !brandColor ? 'teal' : look.palette;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    setSaving(true);
    try {
      const { design, pictures, languages } = look;
      await onSave((current) => ({
        ...current,
        design,
        palette,
        pictures,
        languages,
      }));
      onClose();
    } catch (caught) {
      setError(caught);
      setSaving(false);
    }
  }

  return (
    <Dialog title="Design and languages" drawer onClose={onClose}>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <fieldset className="stack-small">
          <legend className="field-label">Design</legend>
          {designs.map(({ design, name, text }) => (
            <label className="choice" key={design}>
              <input
                type="radio"
                name="design"
                checked={look.design === design}
                onChange={() => setLook({ ...look, design })}
              />
              <span>
                <strong>{name}</strong>
                <small className="muted">{text}</small>
              </span>
            </label>
          ))}
          <p className="field-hint">
            Your logo{palettes ? ' and brand colour come' : ' and colour come'}{' '}
            from{' '}
            <Link
              className="text-link"
              href={`/dashboard/${organizationId}/settings?tab=branding`}
            >
              Settings, Branding
            </Link>
            .
          </p>
        </fieldset>
        {palettes && (
          <>
            <fieldset className="field">
              <legend className="field-label">Colours</legend>
              <div className="check-list">
                {sitePalettes.map((name) => {
                  const colors = name === 'brand' ? null : palettes[name];
                  return (
                    <label className="check" key={name}>
                      <input
                        type="radio"
                        name="palette"
                        checked={(palette ?? 'teal') === name}
                        disabled={!colors && !brandColor}
                        onChange={() => setLook({ ...look, palette: name })}
                      />
                      <span className="site-colors" aria-hidden="true">
                        {(colors
                          ? [colors.ink, colors.hill, colors.sun]
                          : brandColor
                            ? [brandColor]
                            : []
                        ).map((color) => (
                          <span key={color} style={{ background: color }} />
                        ))}
                      </span>
                      {paletteNames[name]}
                    </label>
                  );
                })}
              </div>
              {!brandColor && (
                <p className="field-hint">
                  Choose a colour in Branding to use your own.
                </p>
              )}
            </fieldset>
            <div className="field">
              <label htmlFor={picturesId}>Drawings</label>
              <select
                id={picturesId}
                className="input"
                value={look.pictures ?? 'general'}
                onChange={({ target }) =>
                  setLook({ ...look, pictures: target.value as SitePictures })
                }
              >
                {sitePictures.map((name) => (
                  <option key={name} value={name}>
                    {pictureNames[name]}
                  </option>
                ))}
              </select>
              <p className="field-hint">
                Shown beside doctors who have no photo.
              </p>
            </div>
          </>
        )}
        <fieldset className="field">
          <legend className="field-label">Languages</legend>
          <div className="check-list">
            {siteLanguages.map((code) => (
              <label className="check" key={code} lang={code}>
                <input
                  type="checkbox"
                  checked={look.languages.includes(code)}
                  disabled={code === 'en'}
                  onChange={({ target }) =>
                    setLook(setLanguage(look, code, target.checked))
                  }
                />
                {languageNames[code]}
              </label>
            ))}
          </div>
          <p className="field-hint">
            English is always on. Text without a translation shows in English.
            Turning a language off keeps what you wrote in it.
          </p>
        </fieldset>
        {error != null && <ErrorNotice error={error} />}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save to draft'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
