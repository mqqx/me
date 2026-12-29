# Decisions

Why something is built the way it is. Newest last.

## 2026-12-27 · First version

### <a id="d1"></a>D1 — The other apps are asked by token over the docker network, and their last answer is kept

wealth, office and rent each answer `GET /api/dashboard` for this app only, with a token of their own
(`ME_TOKEN` there), refused when the request came through Cloudflare. Each app works out its own
figures, so a rule such as "overdue" lives in one place. The server asks every 5 minutes and stores
the answer; the page reads only the database. An app that is down therefore neither slows the page
nor empties its card: the last figures stay, with how old they are.

Rejected: reading the other apps' databases, which would tie this app to their schemas; and embedding
their pages, which Access and their CSP forbid.

### <a id="d2"></a>D2 — Air quality comes from Open-Meteo's model for now

Since [D6](#d6) and [D7](#d7) only where neither a station nor GISTDA's satellites cover a place.

It needs no key, covers all places and has the past year at once. But it is a model (CAMS), on a grid
of about 45 km outside Europe, so a local peak can be missed; the page says so. Measured values were
the first choice: Air4Thai's server sends an incomplete certificate chain, and turning the check off
was no option; OpenAQ carries many of the same stations but needs a free key. With a key, OpenAQ can
take over place by place, since readings are stored per place and hour.

### <a id="d3"></a>D3 — Prices come straight from Yahoo, not through wealth

The list also holds things nobody owns, such as an index, which have no place among wealth's
instruments. Yahoo's chart answer is read the same way as there.

## 2026-12-28 · Cities in the page

### <a id="d4"></a>D4 — The cities are kept in the database, under their GeoNames number

They are added, moved and removed in the page. Open-Meteo's city search names each place by its GeoNames
number, so the same city can't be added twice and its name is known in both languages. A new city's past
year is fetched right away; removing one drops its readings, which come back when it is added again. The
list is the only thing here that doesn't refill itself, and it is retyped in a minute, so there is still
no backup.

### <a id="d5"></a>D5 — The air's colours run without steps, along the WHO's

Dark green to purple, blended between fixed shades, so two days of the same level can still be told apart.
Yellow stands at 15 µg/m³, the WHO's guideline for a single day, orange, red and dark red at its interim
targets 25, 37.5 and 75. So "> 15" counts the days from yellow on and "> 25" those from orange on. The average of the last
365 days stands beside the current value: it says whether a number is good or bad for that city.

Until 0.4.0 they followed the US index (yellow at 22, orange at 45), which let Bangkok's worst weeks look mild.
Other air apps still use it and can show a milder colour for the same air.

### <a id="d6"></a>D6 — Measured where an official station is near, estimated only elsewhere

Compared over the same 88 days (October to December 2026), the model was far off on the coast: Hua Hin
8.6 instead of 17.9 µg/m³, Phuket 6.7 instead of 10.5, while Nuremberg came out at 12.5 instead of 9.2.
Cities couldn't be compared that way. So a day counts as measured when a station within 10 km did, averaged
over up to four within 5 km. The other days are filled from satellites in Thailand ([D7](#d7)); those left keep the estimate, faded, and are left out of the average and
the shares of days above 15 and 25. A city without a station has no shares: the model hardly ever reaches
25 where stations do.

- **Air4Thai** answers for Thailand, but remembers only about three months. Its server leaves out
  Let's Encrypt's intermediate certificates, so they lie in `certs/` and Node gets them through
  `NODE_EXTRA_CA_CERTS`; the check itself stays on. When Let's Encrypt moves to new ones, the city falls
  back to estimates and the card says since when.
- **OpenAQ's public archive** has the same stations for the time before, without a key. The two number them
  differently, so `thai-archive.ts` matches them by coordinates. Phuket's files hold only the hours of
  daylight; over October to December that gave 10.0 instead of 10.5, so nine hours are enough for a day.
- **Umweltbundesamt** (API v4) answers for Germany, a whole year at once, in winter time all year.

15 µg/m³ is the WHO's guideline for a single day, 5 the one for a year; each is named only at the figure it
belongs to.

Rejected: aqicn, which passes on the same stations as an index instead of µg/m³; private sensors, of which
Hua Hin's showed 7.9 beside the official 17.8.

### <a id="d7"></a>D7 — Satellites fill what no station measured in Thailand

Pattaya has no station within 10 km, Hua Hin's had no public past before October 2026, and most of July 2026 is
missing for all of them. GISTDA, Thailand's space agency, gives a daily value for every subdistrict since
January 2024, without a key and without gaps. It is computed from satellites, so it was checked against the
official stations over a year, day by day:

| City      | Days | GISTDA follows the station (r) | The model of D2 (r) | GISTDA : station |
| --------- | ---- | ------------------------------ | ------------------- | ---------------- |
| Bangkok   | 337  | 0.93                           | 0.84                | 24.5 : 22.4      |
| Elsewhere | 326  | 0.89                           | 0.69                | 24.7 : 19.5      |
| Hua Hin   | 88   | 0.87                           | 0.45                | 21.1 : 17.8      |
| Phuket    | 330  | 0.81                           | 0.53                | 14.2 : 11.7      |

It follows the ups and downs but reads too high, so each city's values are scaled to its own station over the
days both have. On days that were not used to find the scale, the error was 2 to 4 µg/m³. Without 30 such
days the scale is 0.84, the mean of the four. Tested for Pattaya at the two stations next to it, Laem Chabang
(22 km) and Bo Win (28 km): r 0.96 and 0.95, error 2.5 and 2.3 µg/m³. Around Rayong's refineries the usual scale
is too low (error 5 to 7), so a city there without a station would look too good.

These days count in the average and the shares. They are marked "~" and named in the tip, since they are not
measured on the ground.

Rejected: aqi.in, which shows a full year for Pattaya but shuts out programs; its months, read off the page,
average 19 like ours. Google's Air Quality API keeps 30 days, needs a billing account and blends models too.
AirGradient's private sensors: none within 40 km of Pattaya.
