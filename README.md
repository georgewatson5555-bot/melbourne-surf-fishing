# Brevard Fishing (spacecoastbite.com)

A phone-first website for fishing in Brevard County, Florida, at https://spacecoastbite.com/. It rates each day, picks the best two hours and the spot to try first, and suggests fish, bait and rigs. It also shows tides, the spots on a map, cameras, a catch report and a private catch log.

A switch at the top changes the whole site between three kinds of fishing:

- **Surf**: ten beaches from Satellite Beach to Sebastian Inlet.
- **Inshore**: the Indian River Lagoon, the Banana River and Sebastian Inlet, from shore, kayak or boat.
- **Offshore**: by boat out of Port Canaveral and Sebastian Inlet, from the nearshore reefs to the Gulf Stream. Here the rating mostly answers whether it is a good day to run out.

The choice is remembered in the browser, and a link can open a mode directly: `?mode=inshore` or `?mode=offshore`.

It is a hobby site. It is not an official forecast and is not connected to NOAA, the National Weather Service or the FWC.

## What is in this folder

| File | What it does |
| --- | --- |
| `index.html` | The whole app: markup, styles and the rating logic. |
| `modes.js` | The inshore and offshore spots, fish, rigs and season tables. Surf's are in `index.html`. |
| `tides.js` | Every high and low tide for Canova Beach (NOAA station 8721804) through 2031-12-31. Rebuild it before then. |
| `live.js` | Builds the live conditions in the visitor's browser. See below. |
| `spots-ll.js` | Where each regular spot is (latitude, longitude), looked up from OpenStreetMap data. Used to put an angler's own saved spots on the spot map and to find the nearest regular spot. |
| `curated.json` | Hand-written summaries of local fishing reports, plus the catch report. `updatedAt` is when the reports were last read. |
| `manifest.webmanifest` and the `.png` and `.svg` icons | Let a phone add the site to its home screen, and give browser tabs and shared links a picture. |

## Where the numbers come from

Each time the site opens, and every half hour after that, `live.js` asks:

- the National Weather Service API (`api.weather.gov`) for the Melbourne Beach hourly and daily forecast (grid square MLB 60,51), the latest Surf Zone Forecast and Coastal Waters Forecast from the Melbourne office, and any active alerts for the beach and for marine zone AMZ552. From the Coastal Waters Forecast it reads, day by day, the seas, wind in knots, wave period and advisories for 0 to 20 nm (AMZ552) and 20 to 60 nm (AMZ572), how choppy the intracoastal waters are, and the Gulf Stream's distance from each inlet;
- NOAA's tides API for the wind, pressure and air temperature at Trident Pier, Port Canaveral (station 8721604).

From those it builds one document: wind for each morning and afternoon, the next 72 hours of wind and rain, surf height, rip current risk, thunderstorm potential, chance of rain, water temperature, the boating forecast and warnings. The last good copy is kept in the browser, so a failed check falls back to it and the page says how old it is. When part of a check does not answer (the Weather Service sometimes answers 503 for a forecast square nobody has asked for lately), `live.js` tries again 90 seconds later, up to three times in a row, and a copy with a gap counts as fresh for 2 minutes instead of 15.

The buoy off Cape Canaveral is not used, because its data cannot be read from a web page.

## Catch logs

A visitor's catches and baits are saved in their own browser (`localStorage` keys `msf-catches` and `msf-baits`, with the county's name in the key for counties other than Brevard). Without an account nothing is sent to any server, and the Catches tab has a tool that turns a log into a code, so it can be backed up or moved to another device. Logged in, the log is also kept with the account; see Pro and accounts below.

## Updating the reports

Edit `curated.json` and set `updatedAt` to the time the reports were read. Give each report and catch a `mode` (`surf`, `inshore` or `offshore`) so it shows in the right mode. The bite word and the bait and place hints for inshore and offshore go under `modes`. The site drops report summaries after three weeks and catch report entries after 30 days, and stops using the bite and bait hints when the file is more than a week or so old.

Write every summary in your own words, keep it short, and link to the source.

## Facilities on the spot cards

Each surf spot (in `index.html`) and inshore spot (in `modes.js`) has a `fac` entry: `r` restrooms, `s` showers, `w` water fountain, each `"y"` (yes), `"n"` (no) or `"u"` (not confirmed: the park owner's page doesn't say), plus an optional short `note`. The card shows them on a Facilities line. Offshore spots are open water and have none. The values come from the park owners' own pages and were checked on 2026-12-06; update the date in the About text when you recheck them.

## The Florida county map

`florida.html` is a map of all 67 counties (`florida.js` holds the outlines, from U.S. Census Bureau boundaries). Each county is live, next up, planned, or has nothing worth noting (grey with hash marks). The legend shows only the statuses in use; since 2026-12-06 every county is live. The lists are at the top of the script in `florida.html`: add a county to `LIVE` with its address once its pages exist, or to `NONE`.

## Other counties

Brevard is built into `index.html`, `tides.js`, `modes.js` and `curated.json`. Any other county is a pack, `county-<id>.js`, loaded when the address has `?county=<id>`. A pack sets `window.TIDE_TABLE` (that county's tide table) and `window.MSF_COUNTY`: `live` (forecast grid square, surf forecast section, marine zones, alert point, weather station, report file), `surf` (title, spots with `fac`, bottoms, cameras, map labels), `modes` (inshore and offshore, when written) and `dom` (text to swap in). Catch logs are kept per county. Kinds of fishing a pack doesn't have are hidden. After adding a pack, list the county under `LIVE` in `florida.html`.

Every county other than Brevard has a pack, so all 67 are live (see `florida.html`'s `LIVE` list). Each county's reports file is `curated-<id>.json`.

An inland county has no coast. Its pack has no `surf` and sets `window.TIDE_TABLE=null`, so the site runs Freshwater only: the mode buttons and the Tides tab are hidden, and the Today chart shows the bite rating through the day where the tide curve would be. Its `live` block sets `srf: ""` and `marine: false`, so `live.js` asks for no surf or marine forecast, and `near` is the county's land forecast zone, used for warnings. Any pack can leave out fish its fresh water doesn't have with `modes.fresh.drop`, a list of fish ids such as `["shad", "sunshine"]`. Some fish in `modes.js` are regional (`opt: true`) and show only in a county that lists them in `modes.<mode>.add`: butterfly peacock bass and Mayan cichlids (`peacock`, `mayan`; Glades and Hendry add `mayan` for Lake Okeechobee's canals), Suwannee bass, shoal bass, spotted or Choctaw bass and redbreast sunfish (`suwannee`, `shoal`, `spotted`, `redbreast`, in the rivers where FWC lists them), bonefish and permit inshore and yellowtail and mutton snapper offshore (`bonefish`, `permit`, `yellowtail`, `mutton`, for the Keys, Miami-Dade, Broward and Palm Beach), and red grouper offshore (`redgrouper`, Gulf counties). A new fish also needs a `base` weight in its mode and an `aff` weight in each bottom. A pack's `keep` ({mode: {fish id: text}}) replaces the shared size and bag text; write a closed season in it as "Closed Dec 1 to the end of February and May 1 to Sep 30." and the Tackle page marks the fish Open or Release by the date. Sunrise and sunset are worked out for each county's `live.point`.

## Reports are never empty

Each county has a `curated-<id>.json` with hand-written summaries of local reports and catches, each linked to its source. Reports are shown for five weeks. When a county has no report that recent, the Local reports and Catch report cards show a season guide for the month, labelled as a guide and not a report.

## Kinds of fishing

Coastal counties have up to four modes: Surf, Inshore, Offshore and Fresh. Monroe, Hillsborough and the counties from Wakulla to Pasco have no Surf page, and Santa Rosa, Walton, Flagler and Hillsborough have no Offshore page (no inlet of their own). An inland county has Fresh only. Species, rigs, scoring and the page text for inshore, offshore and freshwater live in `modes.js` and are shared. Each county pack (`county-<id>.js`) supplies only its own spots, titles, offshore inlets (`lanes`, matched by name to the Weather Service's Gulf Stream list) and a few text overrides (`dom`) for tide notes, inlet safety and regional rules. Freshwater has no tide in its rating and uses the wind and rain forecast for a square inland (`live.inland`).

## Cameras

A coastal pack lists its free cameras in `surf.cams` (`name`, `what`, `url`, `modes`) and ties them to spots in `surf.spotCams`; a pack with no surf uses `cams` and `spotCams` at the top level. Prefer county, city and tourism-bureau camera pages, which outlast single resort cams. Counties with no free camera found (2026-12-06): Gulf, Wakulla, Jefferson, Taylor, Dixie, Levy, Hernando and Hillsborough.

## Start page and radar

The site opens on `florida.html`: `index.html` sends any visit with no `?county=` in the address to the map (add `?stay=1` to stop that when testing). Brevard is `./?county=brevard`. The map has a Live radar button, part of Pro, that loops the last hour of the Weather Service's national radar mosaic (a WMS picture from opengeo.ncep.noaa.gov) over the counties. The map is a plain longitude and latitude grid (`x = 77.859674·lon + 6827.231885`, `y = 2732.611302 − 88.017231·lat`), which is why the picture lines up.

## Pro and accounts

Pro is a year pass that lives on a person's account: one payment or a code, then 365 days on every device where they log in. It covers the live radar on the map, the month ahead, log insights and saved spots. A saved spot shows in the spot list like the others, with the county's live tide, wind, waves, rip currents, water temperature and rain, a rating borrowed from the nearest regular spot (one with the same kind of bottom when the angler's note names one), and N/A for bottom, access, parking, restrooms, showers and water unless the note says. It also shows as a pin on the spot map, placed by latitude between the regular spots (offshore: by distance from the nearest inlet). Nothing is unlocked or locked per device, and a code can only be used while logged in: someone who enters a code while logged out is asked to create an account or log in first, and the code is used as soon as they are in.

- `pro.js` holds the price, the Stripe payment link (`pay`) and the email for questions and refunds (`contact`). The "Get Pro" button shows only to someone logged in, and its link carries the account's id (`client_reference_id`) and email (`prefilled_email`), so the year goes on the account that clicked, whatever email is typed at the checkout. Logged out, the Pro boxes say to log in or create an account first. It clears the old per-device keys (`msf-pro`, `msf-pro-until`).
- **Payments.** A Stripe Payment Link ($20, one time) sends buyers back to `florida.html?paid=1`, where `account.js` shows "Turning on Pro" and checks the account every 3 seconds for up to 90 seconds. Stripe tells the Supabase Edge Function `stripe-webhook` (Verify JWT off; it checks Stripe's signature with the secret `STRIPE_WEBHOOK_SECRET`) about each payment. `checkout.session.completed` and `checkout.session.async_payment_succeeded`, when paid, $20 or more before discounts and in US dollars, add 365 days to the account in `client_reference_id` through `pro_purchase_paid`, once per checkout however often Stripe repeats the event. A full refund (`charge.refunded`) takes the year back through `pro_purchase_refunded`. Every checkout is a row in `purchases` (only the service role can reach it). A payment with no account to go on is kept as `unclaimed`; give it to the right account in the SQL editor with `select pro_purchase_assign('<checkout session id>', '<their account email>');`. To refund: Stripe, Payments, the payment, Refund (the whole $20), within 7 days of the purchase.
- `terms.html` has the terms of sale, the refund policy (the full $20 back within 7 days of buying) and the privacy policy. The map's footer, the Pro boxes and About link to it.
- `account.js` runs the logins (email and password) on Supabase, project `spacecoastbite` (`https://qseitwxgquhtkpmordzo.supabase.co`), with its publishable key, which is meant to be in web pages. It keeps the login session in `msf-acct` and the account's last known Pro end in `msf-acct-pro`. The account box (log in, create account, forgot password, a code, log out, delete my account) is drawn by `MSF_ACCT.box` in the Pro card and in the map's Pro box.
- On Supabase: `profiles` (one per account, `pro_until`, readable only by its owner), `codes` (SHA-256 fingerprints of `scb1:` plus each code, with `days`, `max_uses` and `uses`; not readable through the API), `redemptions`, and the functions `redeem_code(p_code)` and `delete_my_account()`. Friend codes have `max_uses` 1, so each works for one account. To add or switch off a code, change the `codes` table in Supabase's table editor.
- Email confirmation is off, so a new account works at once. Password resets send an email from Supabase and land on `florida.html`, which asks for the new password.
- **The log follows the account.** Logged in, the log, the baits an angler trusts and their saved spots are also kept in Supabase's `logs` table: one row per account and county (`data` is the county's catches, baits, saved spots and deletions), readable and changeable only by that account. Every item carries `u` (when it last changed) and deletions are remembered (`msf-<county>-gone`, or `msf-gone` for Brevard), so the newest change wins and a deletion on one device reaches the others. A county page syncs when it opens, when it is looked at again and every five minutes. Logging out takes the log off that device once it has reached the account; another account logging in on the same device starts clean (`msf-owner`).
- **The local report.** A catch logged while logged in also goes into Supabase's `catches` table, which anyone can read: county, kind of fishing, fish, how many, bait and day. The spot (`spot`, `place`) goes in only when the angler ticks Show the spot for that catch; the box starts unticked every time. Notes and times are never sent. Which catches are whose is kept in `catch_owners`, which the site cannot read; only the functions `post_catch`, `remove_catch` and `my_catches` use it, so a catch is tied to the account that posted it without anyone else seeing who that was. Changes wait in `msf-outbox` until they get through. Deleting an account deletes its log and its report catches. The county pages show these as "an angler on this site", and as "A local catch" when the spot is hidden. To remove spam, delete the row in Supabase's table editor.
- **Photos.** Logged in, an angler can add a photo of a catch (it goes with the catch in the local report; one per catch) or of a spot (it shows on the spot's card for 14 days). The phone redraws it first (a JPEG up to 1568 px and a 400 px copy), which drops the GPS and camera details in the file. The Supabase Edge Function `photos` (made in the dashboard's editor, Verify JWT off because it checks the login itself) sends both to Claude (`claude-haiku-5-5`, or the secret `PHOTO_MODEL`) with written rules: fishing or the coast only, nothing sexual, nude, gory, hateful or unrelated; unsure means no. Only an approved photo is kept: the public bucket `photos` (no write policies, so only the function can add or remove files) and the `photos` table (public reads of rows that aren't hidden); `photo_owners` (unreadable from the site) ties each to its account. Limits: 10 approved and 20 tries per account per day, 400 checks a day for the whole site (`photo_checks`). Anyone can report a photo (`report_photo`, one report per account or internet address); two reports set `hidden` until someone looks: show it again by setting `hidden` to false in the table editor, or delete the row and its two files in Storage. Taking a catch out of the report, deleting it, or deleting the account removes its photos too. Uploads are off until the secret `ANTHROPIC_API_KEY` (from platform.claude.com) is set in Supabase's Edge Function secrets; the page asks the function and says "coming soon" until then.
