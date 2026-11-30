# How the sky's clouds work

The sky holds one kind of cloud at a time, the way a real sky usually does,
chosen by the weather, the day, the time of day and what weather is on its way.
The code is `skyRegime` in `src/world/SkyLayers.js`, the low cumulus in
`src/world/Clouds.js`.

## The real thing

- **Fair-weather cumulus** (low, ~1 km in life): rising bubbles of air warmed
  at the ground. They form in the late morning, grow through the afternoon
  and break up and dissolve towards evening. On hot, humid days some grow
  into cumulus congestus and then cumulonimbus. ([Met Office, cumulus](https://metoffice.gov.uk/learning/clouds/low-level-clouds/cumulus);
  [Penn State, single-cell thunderstorms](https://courses.ems.psu.edu/meteo3/node/2024))
- **Altocumulus / a mackerel sky** (mid level, 2 to 6 km): wide fields of
  small rounded puffs, broken and rippled by waves in the upper air. It
  usually means a change is coming, though not always for the worse.
  ([Mackerel sky](https://en.wikipedia.org/wiki/Mackerel_sky))
- **Cirrus** (high, 6 km and up): thin white streaks and mares' tails of ice.
  In fair weather they come alone. They are also the first sign of a warm front,
  hundreds of kilometres and half a day or more ahead of it.
  ([UBC ATSC 113](https://www.eoas.ubc.ca/courses/atsc113/flying/met_concepts/01-met_concepts/01a-clouds/stratiform.html);
  [Met Office, high clouds](https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/clouds/high-clouds))
- **A warm front's sequence**: cirrus, then cirrostratus, then altostratus
  thickening (or altocumulus, if the front is weak), then nimbostratus and the
  rain, usually within about six hours of the altostratus. The cumulus die
  away under the spreading mid-level cloud.
  ([UCAR](https://scied.ucar.edu/cloud-form-weather-fronts); [Warm front](https://en.wikipedia.org/wiki/Warm_front))
- **Stratus / nimbostratus**: the low grey deck of an overcast or rainy day.
- **Cumulonimbus**: thunderheads, the towers of a storm, flat-topped in an
  anvil spread downwind. In summer they build from the afternoon's cumulus.

## In the game

Weather changes every few minutes rather than every few hours, so the front's
sequence runs over the last two minutes before the change.

| Weather | Sky (one kind at a time) |
|---|---|
| Clear | Blue; on some days a few faint cirrus |
| Fair | Each **day** its own (it doesn't change at midday): fair-weather cumulus (most days; forming from about 9 to 11 in the morning, gone by about 6 to 8 in the evening), a mackerel sky across the whole sky (some days, cumulus almost gone), or a sheet of cirrus (some days) |
| Cloudy | Cumulus (most days), or a grey altocumulus sky |
| Overcast | The grey deck, dark low cloud under it |
| Rain | Nimbostratus: the deck thick and dark |
| Storm | Thunderheads where the storm is (seen on the horizon as it comes), the deck, dark low cloud |
| Rain or overcast coming | Cirrus first, thickening; then the mid-level cloud; the cumulus dying away; then the deck as the rain comes |
| Storm coming | The cumulus heaping up; anvil cirrus blowing out ahead |
| Clearing | The deck breaks up first |

Heights in the game: low cumulus 100 to 300 m, the rain deck about 150 m above
the land, altocumulus 560 to 760 m, cirrus 1,050 to 1,350 m, thunderheads up
to about 1.3 km. They're drawn highest first, so a higher cloud never shows
over a lower one.
