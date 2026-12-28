# CozyForgeCA

Design previews and approvals for a small shop that engraves personalised, edge-lit acrylic lamps.

The owner makes a design for each order. The customer enters a code, sees the design, and approves it or asks for a change. If there is no answer in time, the design is approved automatically.

This is an independent project. The term "Etsy" is a trademark of Etsy, Inc. This application uses the Etsy API but is not endorsed or certified by Etsy.

## How an order goes

1. **Order:** add it by hand, or let Etsy sync add it.
2. **Design:** choose a design page, start from an example if you like, or upload files. Every save is a new version that can be opened again. When a customer asks for a change, **Edit version** opens the design they saw, with their request beside it.
3. **Send:** copy the ready-made message into Etsy, then press **I sent it**. The time starts then.
4. **Customer:** opens the link or enters the code, then approves or asks for a change.
5. **Laser:** the PDF of the approved version is marked ready. Print it at actual size.

**The site sends no messages.** The owner copies them, and looks at the order list for news.

## Settings

Nothing here needs code. The most specific setting wins: **shop**, then **lamp type**, then **single order**.

- Whether the customer approves the design at all, and whether they can comment afterwards
- Time limit, weekends, quiet hours, and what happens when time runs out
- What comments and change requests do to the time
- Checklist, extensions, undoing an approval, how long codes work
- Shop name, logo, colours, every text, and the message to copy
- Steps after approval, and lamp types with their starting values

A design keeps the rules it was sent with. Later changes apply only to new versions, unless you choose **Apply to waiting designs**.

**Without approval:** switch off **The customer approves the design**. You then confirm the design yourself, its laser files are ready at once, and the customer only looks at it. Designs already waiting for an answer keep waiting. Comments after approval can be opened or closed at any time, also for designs that are already approved.

## Try it on a computer

You need Node 22.18 or newer, [Inkscape](https://inkscape.org) 1.4, and Python 3 with `numpy`, `opencv-python`, `contourpy`, `fonttools` and `pillow`.

1. Copy `.env.example` to `.env`.
2. Set `LOCAL_DATA=data`, `ADMIN_CODE`, `AUTH_SECRET` and `SITE_URL=http://localhost:3000`. Set `PYTHON` to the Python that has those packages, unless it is the one that `python` starts.
3. Run `npm install`, then `npm run dev`.
4. Open http://localhost:3000/admin.

With `LOCAL_DATA`, everything stays in that folder and neither Neon nor Backblaze is used.

| Command | Does |
|---|---|
| `npm test` | Tests the rules, access, settings, backups and Etsy import |
| `npm run test:files` | Tests the laser files. Needs Python and Inkscape |
| `npm run lint`, `npm run typecheck`, `npm run build` | Check the code and build the site |
| `npm run migrate` | Creates or updates the database tables |
| `npm run backup`, `npm run restore` | Save the database; list or restore backups |
| `npm run examples` | Draws the pictures of new example lamps. Needs Chrome, Python and Inkscape |
| `npm run live` | Prepares the live preview of new example lamps. Needs Chrome and Python |
| `npm run choices` | Draws the pictures of all choices again. Needs Chrome |
| `npm run etsy-sync` | Adds new Etsy orders |

## Put it online

Menu names may change.

### 1. Neon (database)

1. Create a new project at [neon.com](https://neon.com), near the Railway region you will use.
2. Copy both connection strings: pooled for `DATABASE_URL`, direct for `DATABASE_URL_DIRECT`.

### 2. Backblaze B2 (pictures, laser files, backups)

1. Create a bucket and set it to **Private**.
2. Create an application key limited to that bucket, able to read and write. It is shown only once.

### 3. Railway (website)

1. Create a project from this GitHub repository. Railway uses the [Dockerfile](Dockerfile).
2. Under **Variables**, add the ones marked **web** below.
3. Set the pre-deploy command to `npm run migrate`.
4. Generate a public domain, put it in `SITE_URL`, and deploy again.
5. Add a second service from the same repository, named `backup`: start command `npm run backup`, cron schedule `0 8 * * *`, no domain.

Laser files need memory for Inkscape. If saving a design fails while the rest works, look at the service's memory first.

| Variable | Value | Services |
|---|---|---|
| `DATABASE_URL` | Neon pooled connection string | web |
| `DATABASE_URL_DIRECT` | Neon direct connection string | web, backup, etsy-sync |
| `ADMIN_CODE` | Your sign-in code, at least 16 random characters | web |
| `AUTH_SECRET` | At least 32 random characters | web, etsy-sync |
| `SITE_URL` | Such as `https://example.up.railway.app` | web |
| `B2_ENDPOINT` | Such as `https://s3.<region>.backblazeb2.com` | web, backup |
| `B2_BUCKET`, `B2_KEY_ID`, `B2_APPLICATION_KEY` | Bucket name and its key | web, backup |
| `ETSY_API_KEY`, `ETSY_SHARED_SECRET` | From Etsy, see below | web, etsy-sync |

**If `ADMIN_CODE` may have leaked, change it.** That signs out every device of the shop, and customer codes keep working.

**Keep a copy of `AUTH_SECRET` somewhere safe.** If it changes or is lost, everyone is signed out, every customer code stops working, and Etsy must be connected again.

**This repository is public.** Secrets belong only in `.env`, which Git ignores, and in Railway. If one is ever committed, replace it at the service; deleting the file is not enough.

### Restore a backup

1. Create an empty database in Neon and put its direct connection string in `.env` as `RESTORE_DATABASE_URL`.
2. Run `npm run restore` for the list, then `npm run restore -- <name>`.
3. Check the data, then point both database variables at the new database.

Backups older than 30 days are deleted after a new one is saved. They contain the database, not the pictures and laser files: those exist only in the bucket.

## Connect Etsy

1. Request an API key at [etsy.com/developers](https://www.etsy.com/developers).
2. Use `<SITE_URL>/api/etsy/callback` as the callback address.
3. Add both `ETSY_` variables, then choose **Connect** under **Settings**.
4. For automatic sync, add a Railway service: start command `npm run etsy-sync`, cron schedule `*/15 * * * *`, no domain.

The connection only reads. Paid orders are added once per item, and a lamp type can be linked to a listing.

**Before the first customer, read Etsy's current Seller Policy** on contact outside Etsy. The page with the customer's design has no prices, payment or promotion, and the message says that replying on Etsy works too. Also mention the automatic approval in each listing.

## What the customer sees

The lamp on a stand with a switch for its light, the engraved texts, the size next to a bank card, and buttons to approve it or ask for a change. The stand is only a drawing. The light of every picture is a setting: the shop's, a lamp type's or an order's, or one chosen for a single design. The ideas above the comment box, the three steps on the sign-in page and all other texts are in **Settings**, which has a search box.

## Colours and layout

The start colours are in `src/features/settings/fields/look.ts`, and the owner can change them in **Settings**. Keep these rules when you change a page:

| Rule | Why |
|---|---|
| Dark only where a lamp shines (`night` from edge to edge, `window` inside a light page) | A lamp needs the dark, but most people read dark text on a light page better |
| Dusk blue behind the lamps, not black | Next to blue, warm white looks warmer. The colour of the light itself stays true to the lamp |
| The amber of the main button for one thing only: what to do next (`button primary`) | One different thing is found at once. It works only while nothing else has that colour |
| Blue for links and for what is chosen | "Chosen" and "press here" must not look the same |
| Red for problems only | People read red as a warning |
| The menu names the few pages that are open, and is not on the page with a customer's design | A shop is easier to use when it is built as visitors expect. For the design page, see [Connect Etsy](#connect-etsy) |

A test checks that the start colours are easy to read (WCAG AA). Colours chosen in **Settings** are not checked.

## Moving parts of a design

On the map and sky pages, **Shape and texts** has **Move up or down** for the picture and each text; they can also be dragged in the preview. The cloud night lamp has the same for the name and the moon, and its stars can be dragged, resized, added and deleted in the picture. Nothing can leave the acrylic, and saving warns when parts lie on top of each other.

## Example lamps

`/examples` shows made-up lamps to everyone, with a link in the menu and on the sign-in page. Its texts and the switch to hide it are in **Settings**, under the customer page. The same examples are beside each design page: click one to take its style. Under **Templates**, drag them into the order you like, or hide some; visitors see one of each group in turn. To add one, see [studios/README.md](studios/README.md#examples).

The page asks one easy question at a time. First who the lamp is for, then which of three lamps they like, the first marked **Our suggestion**. Then visitors type their own words and see them in five fonts, named by how they feel. Everything has an answer already, so they can skip it. At the end is a text to copy into the order. What they type stays in their browser. One button opens every option. The number of examples and all these texts are in **Settings**. See [Few choices first](studios/README.md#few-choices-first).

A customer can order by the name of an example. A line such as `Style: Paris` in the order makes a new design start from that example, with the customer's own place and words.

## Let visitors try the designs

Under **Website**, each design page has a switch, and all of them are off at first. Switched on, visitors find it at `/try`: the same page as yours, without the settings for the workshop. Switched off, visitors get "Page not found". You can still open it while you are signed in; a line at the top says who can see it. Their design stays in their browser until they order it. Visitors have a limit for each hour, and their drawings wait in a queue, so they cannot keep the server busy.

## Shop page

`/shop` shows your own listings with photos, a price and an order form. It is off at first, too.

1. Add listings under **Listings**. Without photos, a listing shows example lamps of its type.
2. Look at the page yourself, then switch it on under **Website**.
3. Orders arrive in the order list, marked as coming from the shop page, with the buyer's email address. If the buyer made a design, your design page opens with it.

**The site takes no payment and sends no email.** You write to the buyer yourself. The text above the order button says so; change it, the currency and the other texts in **Settings**. The buyer gets a code at once, and approves the design like any other customer.

**If you also sell on Etsy:** your Etsy customers visit this site too, and Etsy does not allow sellers to lead them to buy elsewhere. Read its Seller Policy before you switch the shop page on. The page with a customer's design never links to it.

## Add a design page

Copy a folder and add one entry to a list: see [studios/README.md](studios/README.md).

## How the code is organised

Four layers. Each uses only the ones above it, and `npm run lint` refuses anything else (`LAYERS` in `eslint.config.mjs`).

| Layer | Contents |
|---|---|
| `src/core/` | Database, files, encryption, variables. Knows nothing about lamps |
| `src/ui/` | Building blocks: forms, icons, the lamp on its stand |
| `src/features/` | One folder per subject, with its rules and its database statements |
| `src/app/` | The pages. Each keeps its own actions, and the parts only it uses, beside it |

| Feature | Contents |
|---|---|
| `settings/` | Every setting, one file per subject in `fields/`, and which value applies |
| `orders/` | Orders and designs. `rules.ts` decides everything about time and approval; `customer.ts` and `owner.ts` are what each may do |
| `access/` | Codes, sessions and sign-ins |
| `studios/` | The design pages, the examples, and the Python jobs that make laser files |
| `products/`, `etsy/` | Lamp types, and reading orders from Etsy |
| `listings/` | What the shop page offers, and reading what a buyer sends |

| To add | Change |
|---|---|
| A setting | One line in `src/features/settings/fields/`. The settings page shows it by itself |
| A design page | A folder and one entry in `studios/`: see [studios/README.md](studios/README.md) |
| A page | A folder in `src/app/`. Call `requireOwner()` or `requireCustomer()` first unless everyone may see it |
| A feature | A folder in `src/features/`, and what it may use in `LAYERS` |
| Something to the order page | A file in `src/app/admin/orders/[id]/sections/`. `load.ts` reads the data for all of them |

Files that say "No Next.js here" are tested directly. They import with relative paths ending in `.ts`; everything else uses `@/`.

| Folder | Contents |
|---|---|
| `studios/` | Design pages |
| `python/` | Laser files, cloud night lamp, street data |
| `fonts/` | Fonts for screen and laser |
| `db/` | Tables, backups, storage |

## Privacy

- A customer reaches only their own order, and only the picture, never the laser files.
- Deleting an order deletes its files. Old database backups keep its details for up to 30 days.
- No page has third-party scripts. The map page loads map tiles from OpenStreetMap, for the owner and for visitors who may try it: OpenStreetMap then sees their network address. The page says so.
- An order from the shop page keeps the buyer's name and email address until you delete it. Mention this in the privacy text.
- **A place you put on a map is sent to public OpenStreetMap servers** to fetch its streets. It may be a customer's home, so mention this in the shop's privacy text. No name is sent.
- The site keeps when each customer signed in or came back, for one year, without their network address. Mention this too.

## Credits

- Streets: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL
- Cities: [GeoNames](https://www.geonames.org), CC BY 4.0
- Coastlines: [Natural Earth](https://www.naturalearthdata.com), public domain
- Stars and constellation lines: `studios/map-sky/sky.json`. Its source is not recorded yet
- Map view: [Leaflet](https://leafletjs.com), BSD 2-Clause
- Fonts and emoji shapes: SIL Open Font License, see the `OFL` files in `fonts/`

There is no licence for the code yet, so others may read it but not reuse it.
