'use client';

import type {
  SiteLanguage,
  SiteLibraryPhoto,
  SitePhoto,
  SiteText,
} from '@qms/types';
import { libraryPhotos } from '@qms/validation';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction,
} from 'react';
import {
  FilePicker,
  mediaAccept,
  uploadErrorMessage,
  uploadMedia,
} from '@/components/media-input';
import { library } from '@/features/site/library';
import { languageNames } from '@/lib/clinic-text';
import { moveItem } from './site-draft';
import { shrinkPhoto } from './shrink-photo';

const inLanguage: Record<SiteLanguage, string> = {
  en: '',
  mr: ' in Marathi',
  hi: ' in Hindi',
};

export function LanguageTabs({
  label,
  languages,
  lang,
  onChange,
}: {
  label: string;
  languages: SiteLanguage[];
  lang: SiteLanguage;
  onChange: (lang: SiteLanguage) => void;
}) {
  if (languages.length < 2) return null;
  return (
    <div className="seg" role="group" aria-label={label}>
      {languages.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={code === lang}
          onClick={() => onChange(code)}
        >
          {languageNames[code]}
        </button>
      ))}
    </div>
  );
}

/** One text in the language that is being edited. */
export function TextField({
  label,
  value = {},
  lang,
  max,
  rows,
  hint,
  required,
  autoFocus,
  onChange,
}: {
  label: string;
  value?: SiteText;
  lang: SiteLanguage;
  max: number;
  rows?: number;
  hint?: string;
  required?: boolean;
  autoFocus?: boolean;
  onChange: (value: SiteText) => void;
}) {
  const id = useId();
  const english = lang !== 'en' && value.en;
  const props = {
    id,
    lang,
    className: 'input',
    value: value[lang] ?? '',
    maxLength: max,
    required: required && lang === 'en',
    autoFocus,
    'aria-describedby': english || hint ? `${id}-hint` : undefined,
    onChange: (event: { target: { value: string } }) =>
      onChange({ ...value, [lang]: event.target.value }),
  };
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {inLanguage[lang]}
      </label>
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
      {(english || hint) && (
        <p className="field-hint site-english" id={`${id}-hint`}>
          {english ? `English: ${english}` : hint}
        </p>
      )}
    </div>
  );
}

/** Up and down buttons. The one used keeps the focus after the item moved. */
export function MoveButtons({
  name,
  index,
  count,
  onMove,
}: {
  name: string;
  index: number;
  count: number;
  onMove: (by: -1 | 1) => void;
}) {
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const moved = useRef<-1 | 1>(null);
  const [place, setPlace] = useState('');
  useEffect(() => {
    if (!moved.current) return;
    const [used, other] = moved.current < 0 ? [up, down] : [down, up];
    moved.current = null;
    (used.current?.disabled ? other : used).current?.focus();
  }, [index]);
  function move(by: -1 | 1) {
    moved.current = by;
    setPlace(`${name} is now ${index + 1 + by} of ${count}`);
    onMove(by);
  }
  return (
    <>
      <button
        ref={up}
        type="button"
        className="btn btn-ghost btn-icon"
        aria-label={`Move ${name} up`}
        disabled={index === 0}
        onClick={() => move(-1)}
      >
        <ArrowUp />
      </button>
      <button
        ref={down}
        type="button"
        className="btn btn-ghost btn-icon"
        aria-label={`Move ${name} down`}
        disabled={index === count - 1}
        onClick={() => move(1)}
      >
        <ArrowDown />
      </button>
      <span className="sr-only" role="status">
        {place}
      </span>
    </>
  );
}

/** Rows that can be edited, moved, removed and added. */
export function ItemList<T>({
  label,
  noun,
  items,
  max,
  blank,
  onChange,
  children,
}: {
  label: string;
  noun: string;
  items: T[];
  max: number;
  /** A new row. Without it rows are added in another way. */
  blank?: T;
  onChange: (items: T[]) => void;
  children: (
    item: T,
    change: (item: T) => void,
    row: { index: number; added: boolean },
  ) => ReactNode;
}) {
  // Rows have no id of their own, and the focus must follow a moved row.
  const [keys, setKeys] = useState(() => items.map((_, index) => index));
  const [started] = useState(items.length);
  const [next, setNext] = useState(items.length);
  // Photos are added by the parent once they are uploaded.
  if (keys.length < items.length) {
    setKeys([
      ...keys,
      ...items.slice(keys.length).map((_, index) => next + index),
    ]);
    setNext(next + items.length - keys.length);
  }
  const id = useId();
  return (
    <div className="stack-small" role="group" aria-labelledby={id}>
      <span className="field-label" id={id}>
        {label}
      </span>
      {items.map((item, index) => {
        const name = `${noun} ${index + 1}`;
        const key = keys[index] ?? next;
        return (
          <div className="site-item" key={key}>
            <div className="site-item-body">
              {children(item, (value) => onChange(items.with(index, value)), {
                index,
                added: key >= started,
              })}
            </div>
            <div className="site-item-actions">
              <MoveButtons
                name={name}
                index={index}
                count={items.length}
                onMove={(by) => {
                  setKeys(moveItem(keys, index, by));
                  onChange(moveItem(items, index, by));
                }}
              />
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label={`Remove ${name}`}
                onClick={() => {
                  setKeys(keys.toSpliced(index, 1));
                  onChange(items.toSpliced(index, 1));
                }}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        );
      })}
      {blank !== undefined && (
        <button
          type="button"
          className="btn btn-sm"
          disabled={items.length >= max}
          onClick={() => onChange([...items, blank])}
        >
          <Plus />
          Add {noun}
        </button>
      )}
      {items.length >= max && (
        <p className="field-hint">You can add up to {max}.</p>
      )}
    </div>
  );
}

/** Uploaded photo addresses by id, kept until the draft with them is saved. */
export type PhotoUrls = Record<string, string>;
export type PhotoStore = {
  organizationId: string;
  urls: PhotoUrls;
  setUrls: (change: SetStateAction<PhotoUrls>) => void;
};

export function PhotoImage({
  photo,
  urls,
}: {
  photo: SitePhoto | SiteLibraryPhoto;
  urls: PhotoUrls;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- files are served from the storage domain
    <img
      className="site-photo"
      src={
        'library' in photo ? library[photo.library].image.src : urls[photo.id]
      }
      alt=""
    />
  );
}

/** Photos that are ready to use. Buttons, because one click is the choice. */
export function PhotoLibrary({
  chosen,
  onChoose,
}: {
  chosen?: string | undefined;
  onChoose: (photo: SiteLibraryPhoto) => void;
}) {
  return (
    <details className="site-library">
      <summary>Choose a ready photo</summary>
      <p className="field-hint">
        General pictures, free to use. They don’t show your clinic, so don’t
        describe them as yours.
      </p>
      <div className="site-library-photos">
        {libraryPhotos.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={chosen === name}
            onClick={() => onChoose({ library: name })}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={library[name].image.src}
              alt={library[name].description.en}
              loading="lazy"
            />
          </button>
        ))}
      </div>
    </details>
  );
}

export function PhotoUpload({
  store: { organizationId, setUrls },
  replacing,
  room,
  onAdd,
}: {
  store: PhotoStore;
  replacing?: boolean;
  /** How many photos can still be added. */
  room: number;
  onAdd: (photos: SitePhoto[]) => void;
}) {
  const id = useId();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const several = room > 1;

  async function upload(files: File[]) {
    setError(undefined);
    setBusy(true);
    const added: SitePhoto[] = [];
    try {
      for (const file of files.slice(0, room)) {
        const asset = await uploadMedia(
          organizationId,
          'SITE_PHOTO',
          await shrinkPhoto(file),
        );
        const { url } = asset;
        if (url) setUrls((urls) => ({ ...urls, [asset.id]: url }));
        added.push({ id: asset.id });
      }
      // The next photos need their own answer.
      setSure(false);
      if (files.length > room)
        setError(`Only ${room} more could be added. The rest were left out.`);
    } catch (caught) {
      setError(uploadErrorMessage(caught));
    } finally {
      setBusy(false);
      if (added.length) onAdd(added);
    }
  }

  return (
    <div className="stack-small">
      <div className="field">
        <label className="check">
          <input
            type="checkbox"
            checked={sure}
            disabled={busy}
            aria-describedby={`${id}-rule`}
            onChange={(event) => setSure(event.target.checked)}
          />
          No patient can be recognised in{' '}
          {several ? 'these photos' : 'this photo'}
        </label>
        <p className="field-hint" id={`${id}-rule`}>
          Medical council rules don’t allow photos that show who a patient is.
          Tick this to choose {several ? 'photos' : 'a photo'}.
        </p>
      </div>
      <div className="field">
        <label className="sr-only" htmlFor={id}>
          {several ? 'Add photos' : replacing ? 'Replace photo' : 'Add a photo'}
        </label>
        <FilePicker
          id={id}
          accept={mediaAccept('SITE_PHOTO')}
          busy={busy}
          disabled={!sure}
          image
          multiple={several}
          replacing={replacing}
          onFile={(_, files) => void upload(files)}
        />
      </div>
      {busy && (
        <p className="sr-only" role="status">
          Uploading…
        </p>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
