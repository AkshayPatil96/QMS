'use client';

import type {
  PublicSiteService,
  SiteLanguage,
  SiteLibraryPhoto,
  SitePhoto,
  SiteSection,
} from '@qms/types';
import { siteButtons, siteLimits } from '@qms/validation';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, type FormEvent } from 'react';
import { Dialog } from '@/components/dialog';
import { ErrorNotice } from '@/components/ui';
import { feeRange } from '@/lib/clinic-text';
import {
  ItemList,
  LanguageTabs,
  PhotoImage,
  PhotoLibrary,
  PhotoUpload,
  TextField,
  type PhotoStore,
} from './fields';
import { newReason, sectionKinds } from './site-draft';

const buttonLabels: Record<(typeof siteButtons)[number], string> = {
  queue: 'Join the queue',
  call: 'Call',
  directions: 'Directions',
};

/** Where the facts of a section are kept. */
const sources = {
  doctors: {
    text: 'Names, qualifications, registration numbers and timings come from your doctors. Changes there show on the website at once.',
    links: [['Open doctors', 'providers']],
  },
  services: {
    text: 'Services and fees come from your records. A changed fee shows on the website at once.',
    links: [
      ['Open services', 'services'],
      ['Open branches for fees', 'branches'],
    ],
  },
  timings: {
    text: 'Opening hours come from each branch, and doctors’ timings from each doctor.',
    links: [
      ['Open branches', 'branches'],
      ['Open doctors', 'providers'],
    ],
  },
  contact: {
    text: 'Addresses, phone numbers, directions and registration come from your branches.',
    links: [['Open branches', 'branches']],
  },
} as const;

export function SectionForm({
  section,
  languages,
  startIn,
  services,
  store,
  onSave,
  onClose,
}: {
  section: SiteSection;
  languages: SiteLanguage[];
  startIn: SiteLanguage;
  services: PublicSiteService[];
  store: PhotoStore;
  onSave: (section: SiteSection) => Promise<unknown>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(section);
  const [lang, setLang] = useState(startIn);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();
  const kind = sectionKinds[section.type];

  function close() {
    if (
      draft === section ||
      window.confirm('Close without saving what you changed here?')
    )
      onClose();
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } catch (caught) {
      setError(caught);
      setSaving(false);
    }
  }

  return (
    <Dialog title={kind.label} description={kind.hint} drawer onClose={close}>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <LanguageTabs
          label="Language to edit"
          languages={languages}
          lang={lang}
          onChange={setLang}
        />
        <TextField
          label="Heading"
          value={draft.heading}
          lang={lang}
          max={160}
          hint={
            draft.type === 'intro' ? 'Usually the clinic’s name.' : 'Optional.'
          }
          onChange={(heading) => setDraft({ ...draft, heading })}
        />
        {(draft.type === 'intro' || draft.type === 'text') && (
          <>
            <TextField
              label="Text"
              value={draft.text}
              lang={lang}
              max={draft.type === 'intro' ? 1000 : siteLimits.text}
              rows={draft.type === 'intro' ? 3 : 8}
              hint={
                draft.type === 'text'
                  ? 'Leave an empty line between paragraphs.'
                  : undefined
              }
              onChange={(text) => setDraft({ ...draft, text })}
            />
            <SinglePhoto
              photo={draft.photo}
              lang={lang}
              store={store}
              onChange={(photo) =>
                // Uploading takes a while, and the text can change meanwhile.
                setDraft((now) => ({ ...now, photo }) as SiteSection)
              }
            />
          </>
        )}
        {draft.type === 'intro' && (
          <div className="field">
            <span className="field-label" id="site-buttons">
              Buttons
            </span>
            <div
              className="check-list"
              role="group"
              aria-labelledby="site-buttons"
            >
              {siteButtons.map((button) => (
                <label className="check" key={button}>
                  <input
                    type="checkbox"
                    checked={draft.buttons.includes(button)}
                    onChange={({ target }) =>
                      setDraft({
                        ...draft,
                        buttons: siteButtons.filter((item) =>
                          item === button
                            ? target.checked
                            : draft.buttons.includes(item),
                        ),
                      })
                    }
                  />
                  {buttonLabels[button]}
                </label>
              ))}
            </div>
            <p className="field-hint">
              “Join the queue” shows only while online tokens can be taken.
            </p>
          </div>
        )}
        {draft.type === 'list' && (
          <ItemList
            label="Points"
            noun="point"
            items={draft.items}
            max={siteLimits.items}
            blank={{}}
            onChange={(items) => setDraft({ ...draft, items })}
          >
            {(item, change, { index, added }) => (
              <TextField
                label={`Point ${index + 1}`}
                value={item}
                lang={lang}
                max={300}
                autoFocus={added}
                onChange={change}
              />
            )}
          </ItemList>
        )}
        {draft.type === 'questions' && (
          <ItemList
            label="Questions"
            noun="question"
            items={draft.items}
            max={siteLimits.items}
            blank={{ question: {}, answer: {} }}
            onChange={(items) => setDraft({ ...draft, items })}
          >
            {(item, change, { index, added }) => (
              <>
                <TextField
                  label={`Question ${index + 1}`}
                  value={item.question}
                  lang={lang}
                  max={300}
                  autoFocus={added}
                  onChange={(question) => change({ ...item, question })}
                />
                <TextField
                  label={`Answer ${index + 1}`}
                  value={item.answer}
                  lang={lang}
                  max={2000}
                  rows={3}
                  onChange={(answer) => change({ ...item, answer })}
                />
              </>
            )}
          </ItemList>
        )}
        {draft.type === 'steps' && (
          <ItemList
            label="Steps"
            noun="step"
            items={draft.items}
            max={siteLimits.steps}
            blank={{ title: {}, text: {} }}
            onChange={(items) => setDraft({ ...draft, items })}
          >
            {(item, change, { index, added }) => (
              <>
                <TextField
                  label={`Step ${index + 1}`}
                  value={item.title}
                  lang={lang}
                  max={120}
                  autoFocus={added}
                  onChange={(title) => change({ ...item, title })}
                />
                <TextField
                  label={`Text of step ${index + 1}`}
                  value={item.text}
                  lang={lang}
                  max={500}
                  rows={2}
                  onChange={(text) => change({ ...item, text })}
                />
              </>
            )}
          </ItemList>
        )}
        {draft.type === 'reasons' && (
          <>
            <ItemList
              label="Problems"
              noun="problem"
              items={draft.items}
              max={siteLimits.reasons}
              blank={newReason(draft.items)}
              onChange={(items) => setDraft({ ...draft, items })}
            >
              {(item, change, { index, added }) => (
                <>
                  <TextField
                    label={`Problem ${index + 1}`}
                    value={item.title}
                    lang={lang}
                    max={120}
                    hint="In a patient’s words, such as “Fever and cough”."
                    autoFocus={added}
                    onChange={(title) => change({ ...item, title })}
                  />
                  <TextField
                    label={`Text of problem ${index + 1}`}
                    value={item.text}
                    lang={lang}
                    max={500}
                    rows={2}
                    hint="What you do for it. Don’t promise a result."
                    onChange={(text) => change({ ...item, text })}
                  />
                  <ServiceField
                    label={`Service for problem ${index + 1}`}
                    services={services}
                    value={item.serviceId}
                    onChange={(serviceId) => change({ ...item, serviceId })}
                  />
                </>
              )}
            </ItemList>
            <TextField
              label="When to go to a hospital"
              value={draft.emergency}
              lang={lang}
              max={500}
              rows={2}
              hint="Optional. For example: “Chest pain or trouble breathing? Call 108.”"
              onChange={(emergency) => setDraft({ ...draft, emergency })}
            />
          </>
        )}
        {draft.type === 'photos' && (
          <>
            <ItemList
              label="Photos"
              noun="photo"
              items={draft.photos}
              max={siteLimits.photos}
              onChange={(photos) => setDraft({ ...draft, photos })}
            >
              {(photo, change, { index }) => (
                <>
                  <PhotoImage photo={photo} urls={store.urls} />
                  <TextField
                    label={`Description of photo ${index + 1}`}
                    value={photo.description}
                    lang={lang}
                    max={300}
                    onChange={(description) =>
                      change({ ...photo, description })
                    }
                  />
                </>
              )}
            </ItemList>
            {draft.photos.length < siteLimits.photos && (
              <PhotoUpload
                store={store}
                room={siteLimits.photos - draft.photos.length}
                onAdd={(added) =>
                  setDraft((now) =>
                    now.type === 'photos'
                      ? { ...now, photos: [...now.photos, ...added] }
                      : now,
                  )
                }
              />
            )}
          </>
        )}
        {draft.type in sources && (
          <Source
            {...sources[draft.type as keyof typeof sources]}
            organizationId={store.organizationId}
          />
        )}
        {error != null && <ErrorNotice error={error} />}
        <div className="form-actions">
          <button type="button" className="btn" onClick={close}>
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

/** The service that a problem needs. Its fee is read when a visitor looks. */
function ServiceField({
  label,
  services,
  value,
  onChange,
}: {
  label: string;
  services: PublicSiteService[];
  value?: string | undefined;
  onChange: (serviceId: string | undefined) => void;
}) {
  const id = useId();
  const chosen = services.find((service) => service.id === value);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className="input"
        value={chosen?.id ?? ''}
        onChange={({ target }) => onChange(target.value || undefined)}
      >
        <option value="">None, show no fee</option>
        {services.map((service) => (
          <option key={service.id} value={service.id}>
            {service.name}, {feeRange(service, 'en')}
          </option>
        ))}
      </select>
    </div>
  );
}

function Source({
  text,
  links,
  organizationId,
}: {
  text: string;
  links: readonly (readonly [label: string, screen: string])[];
  organizationId: string;
}) {
  return (
    <div className="stack-small site-source">
      <p>{text}</p>
      <div className="row">
        {links.map(([label, screen]) => (
          <Link
            key={screen}
            className="btn btn-sm"
            href={`/dashboard/${organizationId}/${screen}`}
            target="_blank"
          >
            {label}
            <ExternalLink />
            <span className="sr-only">(opens a new tab)</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function SinglePhoto({
  photo,
  lang,
  store,
  onChange,
}: {
  photo: SitePhoto | SiteLibraryPhoto | null;
  lang: SiteLanguage;
  store: PhotoStore;
  onChange: (photo: SitePhoto | SiteLibraryPhoto | null) => void;
}) {
  const own = photo && 'id' in photo ? photo : null;
  return (
    <div className="stack-small">
      <span className="field-label">Photo</span>
      {photo && (
        <div className="site-item">
          <div className="site-item-body">
            <PhotoImage photo={photo} urls={store.urls} />
            {own && (
              <TextField
                label="Description of the photo"
                value={own.description}
                lang={lang}
                max={300}
                hint="For people who can’t see it, such as “Waiting room”."
                onChange={(description) => onChange({ ...own, description })}
              />
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onChange(null)}
            >
              Remove photo
            </button>
          </div>
        </div>
      )}
      <PhotoLibrary
        chosen={photo && 'library' in photo ? photo.library : undefined}
        onChoose={onChange}
      />
      <PhotoUpload
        store={store}
        replacing={!!photo}
        room={1}
        onAdd={([added]) => {
          if (added) onChange({ ...added, description: own?.description });
        }}
      />
    </div>
  );
}
