# Healthcare Phase 3: clinic websites

**Created**: 2026-12-24
**Status**: draft
**Author**: team
**Epic**: Healthcare pivot ([product-vision.md](../../product-vision.md), Phase 3)

## Problem

Most small clinics have no website, or an old one with last year's fees. Paying
someone to change a doctor's timings or a price is slow, so the site goes stale.
QMS already holds the doctors, fees, branches and registration details, but
patients can see them only on the rate card.

## Goal

A clinic that bought Website gets a site built from the data it already keeps.
Fees, doctors and timings update by themselves. Text and photos are edited in
the dashboard and go live only when someone publishes them.

Success: we can publish a demo clinic's site from its existing data in under 15
minutes, and each demo site scores at least 90 for performance, accessibility
and SEO in Lighthouse on mobile.

## User stories

- As a patient, I find the clinic on Google and see who the doctors are, when
  they sit, what they charge and how to get there, in my language.
- As a clinic owner, I change a fee once and the website, rate card and booking
  page all agree.
- As a clinic owner, I change text and photos, look at the result, and publish
  when I am happy. If I made a mistake, I bring back an earlier version.
- As a clinic owner, I am warned before I publish something that could get a
  doctor into trouble with the medical council.
- As the operator, I choose Home page or Full website for each clinic and
  connect the domain the clinic owns.

## Advertising rules for clinics

The National Medical Commission published its
[Guidelines on Ethical Advertising and Public Communication](https://nmc.org.in/whats-new/download/1874)
on 6 October 2026, in force from that day. They name websites as an advertising
medium and cover doctors and clinical establishments. Penalties for a doctor
range from a warning to suspension and removal from the register (clause 10.1).
The clinic stays responsible for content published through someone else (4.4),
and "healthcare platforms hosting RMP" (registered doctors) must follow the norms
too (9.4), which may include us.

| The guidelines say                                                                                                                                           | What we build                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Factual details are allowed: name, contact, departments, facilities, services, fees (8.3, 9.1)                                                               | Sections made for facts                                                                               |
| A directory of doctors with names, recognised qualifications, specialties, registration details and availability is patient information, not an advert (9.1) | Doctor lists and doctor pages show exactly these, plus services and fees. No free text about a doctor |
| No testimonials, patient stories, before-and-after photos or success rates. Consent alone does not make them acceptable (6.2, 8.1)                           | No such section, and no review, rating or counter section                                             |
| No "best", "No. 1", "leading", "guaranteed", "painless" (8.1 iii, ix)                                                                                        | Checked before publishing, in all three languages                                                     |
| No discounts, coupons or limited offers that solicit patients (8.1 x)                                                                                        | No offer section. Offer words are checked too                                                         |
| A doctor's photo is not allowed where it is self-advertisement or promotion (9.2)                                                                            | Doctor photos are off unless the clinic turns them on, with this explained                            |
| No identifiable patients (6.1, 7.4)                                                                                                                          | Each photo upload asks the person to confirm no patient is visible                                    |
| Promotional content made with AI must say so (7.2)                                                                                                           | We supply no AI photos or text generator                                                              |
| No payment linked to getting individual patients (8.1 vii, viii)                                                                                             | Our price stays a monthly fee, never per booking or per patient                                       |

This is our reading, not legal advice. The word check catches obvious problems
only and never tells a clinic that its site complies. We have not checked the
separate rules of the dental and AYUSH councils.

## Requirements

### Must have

1. **Two sizes, sold as today's `WEBSITE` tiers.** `HOME` is one page plus
   Privacy and Terms. `FULL` has every page below. Both can use the clinic's own
   domain. `CUSTOM` stays "Coming later" until the first such project is agreed.
2. **Pages (full site):** Home, About, Doctors, a page per doctor, Services and
   fees, Gallery, FAQ, Contact, Terms, Privacy, and pages the clinic adds, such as
   "Insurance". Any page except Home, Terms and Privacy can be hidden.
3. **Sections.** A page is a list of sections that can be added, edited, moved,
   hidden and removed:

   | Section           | Content comes from                                                     |
   | ----------------- | ---------------------------------------------------------------------- |
   | Intro             | Typed: heading, text, photo. Buttons: Join the queue, Call, Directions |
   | Text              | Typed: heading, paragraphs, optional photo                             |
   | List              | Typed: heading and short points, such as facilities or insurers        |
   | Doctors           | Clinic data                                                            |
   | Services and fees | Clinic data                                                            |
   | Timings           | Clinic data                                                            |
   | Contact           | Clinic data: address, phone, directions, registration, per branch      |
   | Photos            | Uploaded photos, each with a short description                         |
   | Questions         | Typed: questions and answers                                           |

4. **Three designs** to start with. The clinic's logo and brand colour apply to
   each. A new request becomes a section option every clinic can use.
5. **Languages.** English always, Marathi and Hindi if the clinic switches them
   on. Missing text falls back to English.
6. **Editor** in the dashboard for owners and admins, with a live preview for
   phone and desktop.
7. **Draft, publish and history.** Saving never changes the live site. Every
   published version is kept, and any of them can be loaded back into the draft.
8. **A check before publishing** lists risky words, doctors without a
   registration number, missing translations and photos without a description.
   These warn, and the person can publish after confirming. Terms and Privacy
   must be read and approved once before the first publish.
9. **First site made from clinic data:** choosing a design creates all pages,
   filled in where we have data, with template Terms and Privacy text.
10. **Free address** `<clinic>.<our sites domain>`, and the clinic's **own
    domain** with automatic HTTPS.
11. **Found by Google:** page titles and descriptions, language links, sitemap,
    and structured data for the clinic and its doctors. No ratings.
12. **New clinic data:** opening hours per branch, timings per doctor per branch,
    and an optional Google Maps link per branch. Today hours exist only inside a
    queue, so a clinic that bought only a website has none. Phase 5
    (appointments) needs the doctor timings too. They also appear on the rate card.

### Nice to have

- "Copy from queue" when filling in opening hours.
- Upcoming closed days on the Timings section.
- Google Search Console verification code.

### Out of scope

- Custom HTML, CSS or JavaScript, and free drag-and-drop layout.
- Contact forms. They attract spam and collect health details we do not want to
  store. Patients call, get directions or join the queue.
- Embedded maps, analytics, chat widgets and other third-party scripts. Without
  them the site sets no cookies and needs no cookie banner.
- Blog, news and health articles.
- Machine translation and AI-written text.
- Buying, renewing or transferring domains, and anything to do with email.
- Booking on the clinic's own domain. The button opens our booking page.
- More than one domain per clinic.

## How the public site works

One web app serves the dashboard and every clinic site. `apps/web/src/proxy.ts`
looks at the address a visitor used:

- **Our app's address:** nothing changes, and `/site/...` returns 404.
- **Any other address:** the request is rewritten to
  `/site/<host>/<language>/<path>`. The
  dashboard and sign-in pages do not exist there.

The page asks the API for that host and gets one response with the published
content and the clinic's current facts. It asks once per visit and keeps no copy,
so a changed fee, a new doctor or a publish shows on the next page load. The cost is
that clinic sites are down while the API is down, so the web app and the API belong
in the same region (Mumbai) and both need monitoring.

Clinic pages use their own root layout, so they load none of the dashboard's
styles or scripts and set the right page language. Section components take plain
data and are shared by the public site and the preview.

| Address                                   | Page                                       |
| ----------------------------------------- | ------------------------------------------ |
| `/`, `/about`, `/doctors`, `/services`, … | English                                    |
| `/mr/...`, `/hi/...`                      | Marathi and Hindi                          |
| `/doctors/<name>`                         | One doctor. An old name goes to `/doctors` |
| `/sitemap.xml`, `/robots.txt`             | Made per clinic                            |

### When a clinic is late or drops the feature

| Situation                          | Visitors see                                                      |
| ---------------------------------- | ----------------------------------------------------------------- |
| Paid, or in the grace period       | The site                                                          |
| Paused                             | Clinic name, address, phone and directions. Nothing about payment |
| Website turned off, or deactivated | "This website is not available"                                   |
| Full website changed to Home page  | The home page. Other addresses go to it. Their content is kept    |

A paused clinic can still edit its draft but not publish. The site returns as soon
as the payment is recorded. To take one site down, the operator turns the Website
feature off.

## The clinic's own domain

The clinic buys and renews it. The operator adds it on the organization page, so
nobody can claim a domain that belongs to someone else.

1. The operator enters `citycare.in`. We show the records to add: an A record for
   `citycare.in` and a CNAME for `www`. The owner sees the same records under
   Website → Address and can copy them.
2. "Check now" tests whether the domain points to us and says which record is
   missing or wrong. DNS changes can take a day or two.
   The owner can check too, and we check every domain once an hour.
3. Once it does, HTTPS is set up automatically, `www` and the free address
   redirect to the domain, and Google is told the domain is the main address.

We never ask a clinic to change its nameservers or its email (MX, TXT) records.

### Hosting decides how step 3 is done

| Option                                   | HTTPS for clinic domains                | Watch out for                                                                                                                                                                                                                                 |
| ---------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vercel Pro for the web app (chosen)**  | Automatic, domain added through its API | [Soft limit of 100,000 domains](https://vercel.com/docs/platforms/multi-tenant-platforms/limits). The API, PostgreSQL and Redis need another host, because the queue scheduler must always run                                                |
| One server of our own with Caddy         | Automatic, on first visit               | Everything on one machine that we patch, back up and watch ourselves                                                                                                                                                                          |
| Cloudflare for SaaS in front of any host | Automatic                               | [100 domains included, then $0.10 each](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/). `citycare.in` without `www` needs an Enterprise add-on, unless the clinic's DNS provider allows a CNAME there |

Chosen on 25 December 2026: Vercel Pro, with the API on DigitalOcean and the database
on Supabase. See the [deployment guide](../../deployment.md). Clinic sites are easier to keep
online when they do not share one server with everything else, hence Vercel.

`akshforge.com` has to stay on Cloudflare DNS for file storage. Free addresses
under it still work with Vercel by
[delegating one record](https://vercel.com/docs/domains/working-with-domains/add-a-domain)
(`_acme-challenge`).

## Data model

One migration each in the first, second and fourth pull requests, using this repo's
conventions (foreign keys, UUID ids, `timestamptz(3)`).

**Clinic data (first pull request)**

- `branches`: `weekly_hours` JSONB (same shape as a queue's hours, null means not
  given) and `maps_url` TEXT (Google Maps links only).
- `provider_branch_hours`, one row per doctor and branch: `organization_id`,
  `provider_id`, `branch_id` and `weekly_hours` JSONB.
- `business_settings`: `show_doctor_photos` BOOLEAN, default false. It covers the
  website and the rate card.

**Websites (second pull request)**

`websites`, one per organization:

| Column                                           | Type and rule                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| `organization_id`                                | UUID, primary key, FK                                              |
| `address`                                        | TEXT, unique, 3 to 63 of `a-z`, `0-9` and `-`, not a reserved name |
| `draft`                                          | JSONB                                                              |
| `published_version_id`                           | UUID, FK, null when offline                                        |
| `legal_approved_at`, `legal_approved_by_user_id` | Terms and Privacy approval                                         |
| `domain`                                         | TEXT, unique, null until added (fourth pull request)               |
| `domain_active_at`                               | TIMESTAMPTZ, set when the domain points to us                      |
| `domain_records`, `domain_checked_at`            | JSONB and TIMESTAMPTZ: what the last check found, and when         |
| `updated_at`                                     | Used to refuse a save over someone else's newer one                |

`website_versions`: `id`, `organization_id`, `number` (1, 2, 3 per clinic),
`content` JSONB, `published_by_user_id`, `published_at`. Rows are never changed or
deleted, so there is always a record of who published what.

`media_kind` gains `SITE_PHOTO`: public, 5 MB, JPEG, PNG or WEBP.

**Site content** is one JSON document checked by a shared schema in
`packages/validation`:

```json
{
  "design": "signboard",
  "languages": ["en", "mr"],
  "pages": [
    {
      "id": "home",
      "slug": "",
      "title": { "en": "Home", "mr": "मुख्यपृष्ठ" },
      "description": { "en": "General physician in Sample City" },
      "sections": [
        {
          "id": "a1",
          "type": "intro",
          "heading": { "en": "City Care Clinic" },
          "text": { "en": "Consultations on weekdays and Saturday mornings." },
          "photo": null,
          "buttons": ["queue", "call"]
        },
        { "id": "a2", "type": "doctors" },
        { "id": "a3", "type": "services" }
      ]
    }
  ]
}
```

A photo is `{ "id": "<SITE_PHOTO id>", "description": { "en": "…" } }`. The designs are
`signboard`, `letterhead` and `courtyard`. Facts are never copied into it. Text is plain, so there is no HTML to clean.
Limits: 20 pages, 20 sections per page, 40 photos per section, 5,000 characters
per text, 500 KB in total. The save route needs a larger body limit than the
API's default of 100 KB.

## API changes

Same REST style and guards as the [management API](../../management-api.md).
Clinic routes need `organization:manage`.

| Request                                                                          | Purpose                                                                                             |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET /public/sites/:host`                                                        | Published content and current clinic facts, or the paused details, or `redirectTo`. `404` otherwise |
| `GET`, `POST /organizations/:organizationId/website`                             | Read it as `{ website }`, `null` before the first draft, or create that draft with a chosen design  |
| `PUT .../website/draft`                                                          | Save. Body holds the document and `updatedAt`; `409` when someone saved after it was loaded         |
| `GET .../website/preview`                                                        | Same shape as the public response, using the draft                                                  |
| `GET .../website/checks`                                                         | What the publish check found                                                                        |
| `POST .../website/publish`                                                       | Body `{ updatedAt, confirmed, approveLegal? }`. `409` until findings are confirmed                  |
| `POST .../website/unpublish`                                                     | Take the site offline                                                                               |
| `GET .../website/versions`, `POST .../website/versions/:id/restore`              | History. Restoring loads a version into the draft; publishing it is a separate step                 |
| `PATCH .../branches/:branchId`                                                   | Accepts `weeklyHours` and `mapsUrl`                                                                 |
| `PUT .../providers/:providerId/branches/:branchId/hours`                         | A doctor's timings at a branch                                                                      |
| `PUT /admin/organizations/:id/website/address`                                   | Change the free address. The old one stops working                                                  |
| `PUT`, `DELETE /admin/organizations/:id/website/domain`, `POST .../domain/check` | Connect, remove and test the clinic's domain                                                        |
| `POST /organizations/:organizationId/website/domain/check`                       | The same test for the clinic's owner, who changes the DNS                                           |
| Subscription routes                                                              | A `WEBSITE` feature needs `websiteTier`. The editor reads the size from the preview                 |

- Publishing calls the existing `requireFeature(tx, organizationId, ['WEBSITE'])`.
- Photo ids in a draft must be `READY` `SITE_PHOTO` files of the same clinic.
- Visitors reach the API through our web server and share its IP address, so the
  public route counts requests per clinic address instead of per visitor. A busy site
  is served from a copy a few seconds old and never refused, so nobody can take a
  clinic's site down by opening it many times.
- Creating, publishing, taking offline, address and domain changes go to the audit
  log. Publishing over a warning records which warnings.

New settings, with placeholders in `.env.example`: `SITES_DOMAIN` (free addresses;
when empty in production, clinic sites are off and nothing else changes),
`SITES_INDEXED` (lets search engines list the sites) and, with the last pull request,
the hosting provider's API token.

## Frontend changes

**Operator**

- The plan form gets Website with **Home page** or **Full website**. Beside the
  price it suggests the agreed offer: "1 other feature: website is charged",
  "2: home page is free", "3: full website is free". The operator still sets the
  price.
- The organization page gets a Website card: status, address, domain, records to
  add and "Check now".

**Clinic**

- **Website** in the menu for owners and admins when the plan has it.
- **First visit:** three designs shown with the clinic's own name, logo and data.
  Choosing one creates the draft.
- **Editor:** pages and sections on the left, preview on the right with phone,
  desktop and language switches. On narrow screens, a switch shows one or the other.
  Sections open in the existing drawer and move with up and down buttons, which
  also work from the keyboard. English, मराठी and हिंदी use the tabs from the
  other forms.
- **Clinic-data sections** say "Shown from your doctors" with a link to edit them,
  instead of fields to type in.
- **Publish** opens the check, then shows "Your website is live" and the address.
- **History:** version, date, who published it, and Load into draft.
- **Address:** the free address, the domain and its records.
- Home page clinics see one page to edit. Locked pages say what Full website adds.
- **Branches and doctors:** opening hours with the editor that queues already use.
- **Settings → Branding:** "Show doctor photos on public pages", with the reason it
  is off.

**Photos** are made smaller in the browser before upload: at most 1,600 pixels,
saved as JPEG. Phone photos shrink from several MB to a few hundred KB and lose
their hidden location data.

**Existing pages** move under `app/(app)/` so clinic sites can have their own root
layout. Their addresses do not change.

## Security

- Clinic sites run only our code. There is no field for scripts, HTML, styles or
  third-party embeds. Links must be `https:`, `tel:` or a page of the site.
- Staff cookies stay on the app's own host. `AUTH_COOKIE_DOMAIN` must not be set to
  a parent domain of clinic addresses.
- Reserved addresses such as `www`, `app`, `api`, `media`, `admin` and `mail`
  cannot be taken.
- Structured data is escaped before it is written into the page.
- The public response has no staff names, emails, notes, private files or draft
  text.

## Edge cases

1. **Doctor deactivated after publishing.** Gone from the site at once, and their
   page goes to `/doctors`.
2. **Two doctors with the same name.** The second address ends in `-2`.
3. **Several branches.** Contact and Timings list each branch. Fees are grouped by
   branch only when they differ.
4. **Clinic without Tokens.** "Join the queue" hides itself, as on the rate card.
   The section shows Call and Directions.
5. **A language switched off after publishing.** Its addresses go to English.
6. **Section with nothing to show,** such as Timings without hours: hidden on the
   site, with a note in the editor.
7. **Two people editing.** The second save gets a message to reload and keeps
   their typed text on screen until they do.
8. **An old version uses a removed photo.** Photos stay in storage, so it still
   works.
9. **An old version has a section type we changed.** The schema must keep reading
   old documents. A test loads one saved example of every section.
10. **The word "best" in a harmless sentence.** It is a warning, not a block.
11. **Domain not renewed, or pointed elsewhere.** A stranger may buy it, so the
    free address must not keep leading there. The hourly check notices it, and
    the free address works again. The same happens when no check has succeeded
    for a day. The operator then removes the domain.
12. **Two clinics want the same address.** First come, first served; the form
    suggests another.
13. **Test and staging sites** tell search engines not to list them.

## Testing criteria

- **Unit:** content schema limits and unknown fields; word check in three
  languages, including words inside other words; host to site; language and page
  addresses; which tier shows which page; offer suggestion for 0 to 3 features;
  reserved addresses.
- **Integration:** another clinic's site, versions and photos are never readable or
  editable; only owners and admins can edit; saving over a newer draft fails;
  publishing needs the feature, confirmation and one legal approval; restore
  changes only the draft; draft text never appears in the public response; paused,
  turned-off and deactivated clinics return the right state; changed fees appear
  without publishing.
- **E2E:** the operator sells Full website; the owner creates a site, edits text in
  two languages, adds a photo, sees the warning for "best", publishes, and a
  visitor opens it at `<clinic>.localhost`; the owner restores the first version;
  the clinic is paused and visitors see the contact details. Dashboard addresses
  return 404 on a clinic host.
- **By hand:** Lighthouse and keyboard use on each design, Marathi and Hindi reading
  checked by a native reader, and one real domain connected from start to finish.

## Delivery

Four pull requests into `staging`, in order:

1. **Clinic data:** branch hours, doctor timings, maps link and the doctor photo
   setting, in the dashboard and on the rate card.
2. **Public site:** content schema, tables, three designs, host handling, languages
   and SEO. Demo clinics get a site from the seed. Clinics cannot buy it yet.
3. **Editor:** drafts, preview, photos, check, publish and history. Website becomes
   available in the plan form, with the offer suggestion.
4. **Own domain:** connecting, checking and redirects. Needs the hosting choice.

## Approaches considered

- **One JSON document per version (chosen)** over tables for pages and sections.
  Publishing and going back are one copy, and a half-saved page cannot happen. We
  never need to search inside sections.
- **Serving sites from the existing web app (chosen)** over a separate app. It
  shares the types, components, deployment and tests. Separate root layouts keep the
  two apart, and it can be split later.
- **Reading current data on every visit (chosen)** over a page cache. Next.js serves
  the old page to the first visitor after a quiet spell and refreshes it afterwards, so
  a small clinic's site could show last week's fee. Clearing the cache on each change
  has a dozen places to forget. If traffic ever needs it, the API can keep a copy for
  a few seconds.
- **Warnings (chosen)** over blocking risky words. A word list cannot judge meaning,
  and blocking would wrongly suggest that whatever passes is allowed.
- **Restore into the draft (chosen)** over switching the live site at once, so nobody
  brings back an old version without seeing it.

## Decisions needed

| Decision                                            | Recommendation                                                                                     | Needed before   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------- |
| Doctor photos on public pages                       | Off by default, and the clinic can turn them on. The rate card, which shows them today, follows it | PR 1            |
| Which domain the free addresses use                 | The product's own domain once it has a name, or `akshforge.com` until then                         | First live site |
| Hosting                                             | Decided: Vercel Pro for the web app, DigitalOcean for the API, Supabase for the database           | PR 4            |
| Who checks Terms, Privacy and the advertising rules | A lawyer reads the template text once, before the first clinic publishes                           | First live site |

Until WhatsApp (Phase 4) and appointments (Phase 5) are built, a clinic can have only
one of the three features that earn a free website. For early clinics, the operator
can set the website price to 0 by hand.
