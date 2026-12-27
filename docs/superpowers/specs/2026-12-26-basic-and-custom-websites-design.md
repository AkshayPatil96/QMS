# Basic designs and custom websites

**Created**: 2026-12-26
**Status**: approved 2026-12-26
**Author**: team
**Epic**: Healthcare pivot ([product-vision.md](../../product-vision.md)), follows
[Phase 3, clinic websites](2026-12-24-clinic-websites-design.md)

## Problem

The three designs built in Phase 3 look like plain documents: no pictures, little
colour, and every clinic looks the same. Clinics will not pay for that. Some
clinics also want a website of their own, made from an idea or a website they
like, and today we can only sell them a template.

## Goal

1. Every clinic with Website chooses from **three modern basic designs** at no
   extra cost.
2. A clinic can pay extra for a **custom website**, designed for it alone and filled
   by the same dashboard.
3. **Two demo websites** in the dashboard show what custom means.

## What the clinic gets

|                                                    | Basic                                                    | Custom                                               |
| -------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| Design                                             | One of three, shared with others                         | Made for this clinic, from its ideas or references   |
| Colours, photos, text                              | Clinic chooses                                           | Designed with the clinic, and it can edit text later |
| Movement                                           | A little, such as opening a menu                         | Designed movement, such as drawings that react       |
| Doctors, fees, timings, branches, "Join the queue" | From the dashboard, always current                       | From the dashboard, always current                   |
| English, Marathi, Hindi                            | Yes                                                      | Yes                                                  |
| Own domain, Google, Terms and Privacy              | Yes                                                      | Yes                                                  |
| Price                                              | The Website price, or free with other features as agreed | One-time design fee, plus the monthly Website price  |

A custom website is **not a template**. The demos are examples of quality, never
something a clinic picks and gets a copy of.

## User stories

- As a clinic owner, I pick a design and it already looks good with my own doctors
  and fees, before I upload a single photo.
- As a clinic owner, I open two demo websites, see how a custom one differs from the
  basic designs, and ask for one with links to websites I like.
- As a clinic owner with a custom website, I change a fee or a sentence myself,
  without calling anyone.
- As the operator, I see the request, agree a price, build the website and turn it on
  for that clinic only.
- As the operator, I show a demo to a clinic that is not a customer yet by sending
  a link.

## Part 1: three basic designs

The approved mock-ups become the designs. They replace the three old ones.

| Design      | Mock-up               | Character                                              |
| ----------- | --------------------- | ------------------------------------------------------ |
| **Sunrise** | Sunrise Family Clinic | Friendly and rounded, with a drawn scene               |
| **Pulse**   | CarePoint Diagnostics | Large type, colour blocks and one line running through |
| **Arch**    | Shanti Ayurveda       | Calm and centred, with photos in arches                |

Four choices keep two clinics with the same design from looking the same:

1. **Colours:** four ready palettes per design, or the clinic's own brand colour.
2. **Pictures:** drawings that suit the type of clinic (general, dental,
   physiotherapy, Ayurveda, laboratory). The first choice follows the establishment
   type in the clinic's profile.
3. **Photos:** a starter library of about 25 free-licence photos, and the clinic's own
   uploads.
4. **Sections:** order, and which ones are shown, as today.

Two new sections, for every design:

- **Your first visit:** numbered steps, each with a title and a sentence.
- **What brings you in?** Common problems, each linked to one of the clinic's
  services, so the fee beside it is always current. It includes an optional
  "go to a hospital" note.

The intro gains a small card with today's opening hours, read from the clinic's
hours. Inner pages (Doctors, Services, Contact and the rest) are designed too, not
only Home.

**Library photos never pretend to be the clinic.** They are for general pictures, such
as leaves or test tubes. They cannot be used for a branch, a doctor or the gallery.

Nothing is online yet, so the old designs are removed. Saved drafts and versions that
name an old design open in a new one: Signboard as Pulse, Letterhead as Arch and
Courtyard as Sunrise.

## Part 2: custom websites

### How it connects to the dashboard

A custom website is a design of our own for one clinic, drawn from the same two
sources as every other site:

- **Facts** come from the dashboard on every visit: doctors, registration, services,
  fees, timings, branches, phone, and whether the queue can be joined.
- **Text and photos** come from the website editor, with its languages, warnings,
  preview, publishing and history.

The custom part is the layout, drawings, type, colours and movement. Each type of
section has its own custom look, so a section the clinic adds later gets it too. Where a
design treats one section in a special way, such as the closing words of Pearl Dental, it
finds that section by its id.

This keeps the whole Phase 3 machinery: own domain, HTTPS, pausing for late payment,
sitemap, language addresses, Terms and Privacy.

### Where the code lives

**Decided: one folder per clinic inside the web app**, at
`apps/web/src/custom-sites/<name>/`. This changes our earlier rule that a custom site
is a separate project outside this repository. The
[product vision](../../product-vision.md) is updated to match.

|                                        | Folder in the web app (chosen)     | Separate project per clinic                        |
| -------------------------------------- | ---------------------------------- | -------------------------------------------------- |
| Domain, HTTPS, pausing, languages, SEO | Already there                      | Build once as a starter, then copy to each project |
| Preview and publish in the dashboard   | Already there, needs small changes | Needs a new way to show drafts                     |
| Security updates                       | Once                               | Once per clinic                                    |
| Releasing a design change              | Goes out with the product          | Goes out alone                                     |
| Another developer builds it            | Needs access to this repository    | Easy                                               |
| Clinic takes its code away             | After a buyout, see below          | Possible                                           |

The rule was there to avoid a branch per customer. A folder keeps that promise: one
codebase, one deployment. A separate project still makes sense when a clinic brings
its own developer. The public API already gives such a project the clinic's facts, and
that work would be quoted separately.

### From request to live site

1. **Ask.** The clinic fills in a short form: up to five links, what it wants, and a
   phone number.
2. **Agree.** The operator calls, agrees the pages, price and number of changes in
   writing, and records the price.
3. **First payment.**
4. **Design.** We make a mock-up for desktop and phone with the clinic's real facts,
   and send a private link. The clinic asks for changes and approves it.
5. **Build.** We build it and connect it to that clinic only.
6. **Check.** The clinic sees it in the editor's preview with its own data, reads the
   text and approves it.
7. **Second payment, then publish.** The old design stays online until this moment, and
   the history can bring it back.

**A reference is for ideas only.** We may take a mood, a kind of layout or a kind of
movement. We never copy another website's text, photos, logo, code or its whole look.
The request form says so.

The [advertising rules](2026-12-24-clinic-websites-design.md#advertising-rules-for-clinics)
apply to custom websites in full. When a reference has reviews, ratings, patient counts
or before-and-after photos, we leave them out and tell the clinic why.

### If the clinic stops or changes

| Situation                       | What happens                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------ |
| Late payment                    | Same as every site: grace period, then contact details only                          |
| Goes back to a basic design     | Its pages, text and photos show in the basic design. The custom design can come back |
| Drops Website                   | The site goes offline. Nothing is deleted                                            |
| Asks for changes after handover | Text and photos: the clinic does it. Design: quoted as new work                      |
| Leaves but keeps its website    | It can buy the website out for a one-time payment                                    |

**Buyout.** After the payment we move the clinic's folder to a repository of its own and
give the clinic access. Nothing is built for this now; the first one is done by hand.

- The clinic gets the design, the code, and its text and photos as they are that day.
- The dashboard no longer fills the website. Doctors, fees and timings become fixed
  text, and "Join the queue" is removed. The clinic arranges its own hosting and updates.
- To keep this possible, a custom site keeps its own images, fonts and styles in its
  folder, and uses only photos and fonts that we may pass on.

## Part 3: the two demos

**Pearl Dental** and **MoveWell** are built as real custom websites. The calm colours of
their mock-ups looked dull once built. So MoveWell was designed again on 2026-12-27, and
Pearl Dental kept its shapes and got new colours. They are the first two users of Part 2,
so they also prove that it works.

**Colour.** A custom site has two or three brand colours, each with one job and a steady
share of the home page. The shares are measured on the two demos, with photos as the
rest:

| Colour    | Share of the page | Job                                                | MoveWell  | Pearl Dental |
| --------- | ----------------- | -------------------------------------------------- | --------- | ------------ |
| Base      | 50–60%            | Background to read on                              | Off-white | Pearl white  |
| Main      | 30–40%            | The first screen, one panel, the end, and all text | Aubergine | Midnight     |
| Highlight | 1–3%              | One idea of the brand and the main button          | Marigold  | Coral        |

The one idea is the tape at MoveWell and the thread that carries the pearls at Pearl
Dental.

Strong and quiet, not pale and not loud: no pastel tints of the main colour, no
gradients as decoration, and photos take on the colours of the brand.

Each demo has one main movement that belongs to its subject. Everything else stays quiet.

| Demo             | Main movement                                                                                                                                     | Smaller ones                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Pearl Dental** | A pearl travels along a thread down the page. At "What brings you in?" it becomes a necklace, and tapping a pearl shows the treatment and its fee | The first photo opens like a shell, and the lamp at the end switches on                 |
| **MoveWell**     | Physiotherapy tape rolls onto the athlete's shoulder. At "Where does it hurt?" choosing a place puts tape on it and shows the session and its fee | One strip of tape unrolls under the first-visit steps, and strips show the week's hours |

Rules for movement, on demos and on every custom site:

- The page is complete and readable without it: with scripts blocked, on an old
  browser, or when the visitor's device asks for reduced motion.
- It never delays reading or tapping, never takes over scrolling, and never plays sound.
- Start with CSS. Add an animation library to one site only when CSS cannot do it.
- On a mid-range phone, the main content appears within 2.5 seconds, a tap answers
  within 0.2 seconds, and nothing jumps while loading.

The demos are ordinary clinics in our own system, with invented names, doctors and
registration numbers. So a sales call can include this: change a fee in the demo
clinic's dashboard, reload the demo, and the new fee is there.

Every demo page has a bar at the top:

> **This is a demo.** Pearl Dental Care is not a real clinic. Your website will be
> designed from your own ideas.

Search engines are told not to list the demos.

### Where clinics see them

On **Website → Choose a design**, below the basic designs, and later from "Design and
languages" in the editor:

```text
 Choose a design for your website
 ┌────────────┐  ┌────────────┐  ┌────────────┐
 │  Sunrise   │  │   Pulse    │  │    Arch    │      Included with your website
 │ [Use this] │  │ [Use this] │  │ [Use this] │
 └────────────┘  └────────────┘  └────────────┘

 Want a website designed only for you?
 Show us websites you like, or tell us what you have in mind. We design
 yours from scratch, with modern movement, and connect it to your dashboard,
 so doctors, fees and timings stay up to date.

 ┌──────────────────────┐  ┌──────────────────────┐
 │ Pearl Dental (demo)  │  │ MoveWell (demo)      │
 │ [Open demo ↗]        │  │ [Open demo ↗]        │
 └──────────────────────┘  └──────────────────────┘
 These are demos. Yours will be designed from your ideas.
 One-time price, agreed with you before we start.

 [Ask for a custom website]
```

After asking, the same place shows where things stand: "We have your request and will
call you", "We are making your website", or "Your website is ready. Look at it and
publish".

## Price

The amounts are for the operator to decide. The product supports this:

- **One-time design fee**, agreed per clinic and recorded on the request. Recommended:
  half before design starts and half before publishing.
- **Monthly Website price**, as today. It covers hosting, updates and small repairs.
- The "free website" offers cover basic designs only. Custom is always extra.

Recommended terms, to be read by a lawyer with the other terms:

- One design, with two rounds of changes. Further rounds are quoted.
- The clinic owns its name, logo, text, photos and domain. We own the design and code,
  and the clinic can use them while its Website plan is active, or for good after a
  buyout.
- The clinic confirms that it may use the photos and logo it sends.

## Data model

Two migrations, in this repository's conventions.

**`websites`** gains `custom_site` TEXT, null for a basic design. It is the name of the
folder and is unique, so one clinic's design can never be given to another.
**`website_versions`** gains the same column: the design a version was published with.
Visitors keep the old design until the clinic publishes with the new one.

**`website_requests`** (new):

| Column                             | Type and rule                                       |
| ---------------------------------- | --------------------------------------------------- |
| `id`, `organization_id`            | UUID. At most one open request per clinic           |
| `links`                            | TEXT[], 0 to 5, `https` or `http` only              |
| `wishes`, `phone`                  | TEXT, up to 2,000 and 20 characters                 |
| `price_paise`, `agreed_at`         | Null until agreed, then set together                |
| `note`                             | For the operator only, never sent to the clinic     |
| `closed_at`                        | Set when the site is live or the request is dropped |
| `created_by_user_id`, `created_at` |                                                     |

**`subscription_payments`**: `covers_from` and `covers_until` may both be null, which
means a one-time payment. Today every payment must cover a period and moves the paid-up
date, so a design fee would wrongly give the clinic free months.

**Site content** (the JSON document):

- `design` accepts the three new names. Old names are read as described in Part 1.
- New optional fields `palette` and `pictures`. Without them, the design's first
  palette and the general drawings are used. These names, and those of library photos,
  can never be dropped, because old published versions use them.
- New section types `steps` and `reasons`. Each reason has an id, a title, a sentence
  and an optional service id.
- A photo is either an uploaded file, as today, or the name of a library photo.

`custom_site` is not part of the content, so restoring an old version cannot switch a
custom site on or off.

## API changes

| Request                                               | Purpose                                                                                                              |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `GET /public/sites/:host`, `GET .../website/preview`  | Also return `customSite`, or null. Null as well when the plan is not `CUSTOM`                                        |
| `POST /organizations/:organizationId/website/request` | Ask for a custom website. `409` when one is open                                                                     |
| `GET .../website/request`                             | Where the clinic's request stands, without the operator's note, and the demos it can open                            |
| `GET /admin/website-requests`                         | Open requests, oldest first                                                                                          |
| `PATCH /admin/website-requests/:id`                   | Price, note, closed. Publishing the new design also closes the request                                               |
| `PUT /admin/organizations/:id/website/custom-site`    | Connect a custom design, or null to go back to the basic one. Written to the audit log                               |
| Subscription routes                                   | `websiteTier` accepts `CUSTOM`. Payments accept no dates for a one-time payment, which leaves the paid-up date alone |

The request routes need `organization:manage` and the Website feature. Links are shown
as text to the operator and never fetched by our server.

## Frontend changes

- **`features/site`**: styles split into one shared file and one per design; new
  sections, drawings and palettes.
- **`custom-sites/<name>/`**: page component, styles, fonts, a starting document with
  the sections and ids the design expects, and a `demo` mark for the two demos. One list
  names every folder.
- **Editor**: palette, pictures and library photos in "Design and languages"; forms for
  the two new sections. With a custom site, the design choice is replaced by "Your custom
  design", and the starting document can be loaded into the draft.
- **Choose a design**: the block above, with the request form in the usual drawer.
- **Operator**: "Custom website" in the plan form, a Requests page with a count in the
  menu, the custom design on the organization page, and "One-time" when recording a
  payment.

## Edge cases

1. **The clinic deletes or hides a section the custom design expects.** The rest closes
   up around it. Each custom site is tested with every section removed in turn.
2. **A long clinic name, one doctor, ten doctors, no photos, no hours, four branches.**
   Basic designs and custom sites are tested with all of these.
3. **A clinic has no service that fits a problem.** The problem shows without a fee.
4. **A service in "What brings you in?" is removed.** Same: no fee and no broken link.
5. **`custom_site` names a folder that is gone.** The basic design is shown and the
   error is logged.
6. **Plan changed from Custom to Full.** Visitors see the basic design at once. The
   operator is told so before saving.
7. **A visitor joins the demo clinic's queue.** The demo queue stays closed except during
   a presentation, and the bar says that the clinic is not real.
8. **Marathi and Hindi text is longer or taller.** Every design is tested in all three
   languages.
9. **The clinic does not answer after the design is ready.** The request stays open and
   the old design stays online.

## Testing criteria

- **Unit:** old design names; text contrast of at least 4.5:1 in every palette; new
  sections within limits; a reason without a service; one-time payments leave the
  paid-up date alone.
- **Integration:** another clinic's request is never readable; the note never reaches the
  clinic; the same custom design cannot be connected twice; `customSite` is null
  without the Custom plan.
- **Browser tests:** a clinic chooses each basic design; asks for a custom website; the
  operator connects it; the clinic previews and publishes; a changed fee shows on the
  custom site; the site still works with scripts blocked and with reduced motion.
- **Size check:** a basic site loads nothing from any custom site, and one custom site
  loads nothing from another.
- **By hand:** every page on a phone, a tablet and a desktop, keyboard use, speed on a
  slow connection, and Marathi and Hindi read by a native reader.

## Delivery

Five pull requests into `staging`, in order. Each can go live on its own.

1. **Sunrise**, with everything the basic designs share: palettes, drawings, photo
   library and the two new sections. It replaces Courtyard.
2. **Pulse and Arch.** They replace Signboard and Letterhead, and the old styles go.
3. **Custom sites**, with **Pearl Dental** as the first one. It starts with the size check
   above, because it decides how custom code is loaded. If the web framework cannot keep
   the sites apart, we stop and choose again before building more.
4. **MoveWell** demo.
5. **Selling it:** the block under the basic designs, the request form, the operator's
   Requests page and one-time payments.

Before the demos are shown to clinics: replace the shoe photos that show makers' logos,
and create the two demo clinics on the live system.

## Out of scope

- Buying or adapting templates from Webflow or anyone else. They are for ideas only.
- An online shop for designs, or paying the design fee online. Razorpay is Phase 6.
- Drag-and-drop design, and custom code written by clinics.
- The number of people waiting on the public site. It could be added later.
- Contact forms, chat, maps and tracking scripts, for the reasons in the Phase 3 plan.

## Decisions

Decided on 2026-12-26: custom code lives in a folder in the web app, and a clinic that
leaves can buy its custom website out for a one-time payment.

Still needed:

| Decision                          | Recommendation                                                             | Needed before |
| --------------------------------- | -------------------------------------------------------------------------- | ------------- |
| How the design fee is paid        | Half before design, half before publishing                                 | PR 5          |
| Rounds of changes included        | Two                                                                        | PR 5          |
| Price of a buyout                 | The operator decides, and says in the first agreement that it is possible  | First project |
| Lowest price for a custom website | The operator decides. The dashboard says "agreed with you before we start" | First project |
