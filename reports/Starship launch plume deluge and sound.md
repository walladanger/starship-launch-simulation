# Starship's launch cloud bursts sideways first

At Pad 2 a Starship launch runs in a fixed order: about 14 seconds of plain white water, then steam driven out of two opposite trench mouths, then a cloud that rises only after its sideways speed is spent. A simulation goes wrong if it shows steam before engine start, a cloud climbing the vehicle at T+0, or one all-round ring of smoke. The water starts at T-17 s, the engines are commanded at T-3 s, and release is at T+0 ([SpaceX, Flight 12](https://www.spacex.com/launches/starship-flight-12)). Cold vapour beside the vehicle should sink and be drawn in at the base. The flame is mostly hidden in the trench until the rocket climbs. Pressure waves leave the plume as a continuous train of thin arcs at about the speed of sound, not as a single ring. The sound is well measured, but only for older vehicles on Pad 1: 145.7 dB at 1 km, with most energy at 4 to 16 Hz ([Gee et al. 2025](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)). No source found gives a measured height, speed or shape for any Pad 2 cloud, so every Pad 2 cloud number below is an estimate built from Starship Flight 1 and the Space Shuttle.

**How each number is marked.** The state of knowledge is 30 December 2026.

| Mark | Meaning |
|---|---|
| **measured** | A measured value stated in a source that was read |
| **graph** | Read by eye off a published graph: about ±2 dB, ±2 s, ±10 % in pressure |
| **modelled** | Computed or predicted by the source, not observed |
| **planned** | SpaceX's published plan; SpaceX calls all its times approximate |
| **page** | Read through a tool that summarises web pages, or taken from a secondary page such as Wikipedia |
| **excerpt** | Seen only in a search result, because the page could not be opened. Wording and context are unchecked. This covers all NASASpaceflight and FAA items |
| **estimate** | Calculated or judged for this research. Not published data |

## Water runs alone for fourteen seconds

Pad 2 has three water outlets: two flame buckets in the trench, the ridge cap between them, and a water-cooled top deck plate ([NASASpaceflight](https://www.nasaspaceflight.com/2026/05/spacex-starship-pad-first-launch/), excerpt). Gas generators burn methane and oxygen to turn liquid nitrogen into gas, and that gas pushes the water out of its tanks ([NASASpaceflight](https://www.nasaspaceflight.com/2025/09/spacex-intensifies-testing-pad-2-starbase/), excerpt). **The buckets and ridge start at T-17 s** (planned; the split between outlets is excerpt only). Pad 1 started its water at T-10 s on Flight 11 ([SpaceX, Flight 11](https://www.spacex.com/launches/starship-flight-11), planned). One news site says the water starts 17 s before ignition, but the published timeline counts from liftoff, so the gap before engine start is 14 s.

**The top deck follows a different schedule.** It was described before Flight 12 as reaching full power once the rocket clears the mount ([NASASpaceflight](https://www.nasaspaceflight.com/2026/05/spacex-starship-pad-first-launch/), excerpt). No source confirms what it did in flight, and none gives its spray height or width. For the simulation, start it weakly near T+0 and bring it to full strength when the engines pass the top of the mount.

The clip of the top deck deluge around Booster 19 needs care as a reference. That event was a pad test on **12 April 2026**, at the end of detanking, not the Flight 12 countdown ([NASASpaceflight forum](https://forum.nasaspaceflight.com/index.php?topic=63397.660), excerpt; the date was matched to a separate test list). The engines were off, so it shows how the water looks and says nothing about launch steam. The better steam reference is the 14-second firing of all 33 engines on 7 May 2026, when large clouds of mist formed on both sides of the mount ([Tesla Oracle](https://www.teslaoracle.com/2026/05/09/flight-12-starship-booster-19-performs-a-full-duration-33-engine-static-fire-test-ahead-of-launch/), page).

| Water figure | Applies to | Status |
|---|---|---|
| Up to about 422,000 US gal per operation | Both pads, regulatory maximum | [FAA](https://www.faa.gov/media/94346), excerpt |
| About 316,500 gal of that turned to vapour at ignition | SpaceX's estimate from earlier Pad 1 operations | [FAA](https://www.faa.gov/media/94346), excerpt |
| About 180,000 gal per use | Pad 1 as flown, Flights 2 and 3 | [NPR](https://www.npr.org/2024/10/10/nx-s1-5145776/spacex-texas-wetlands), excerpt |
| 650,000 gal per minute | Pad 2 flame deflector | [Post on X](https://x.com/SawyerMerritt/status/2075627814846414852), excerpt; no SpaceX statement found |

The flow figure is weak but plausible. It equals about 41,000 kg/s, or roughly 1.6 kg of water for each kg of exhaust (estimate, using 80.8 MN of thrust and 330 s of specific impulse). At that rate 422,000 gal lasts 39 s, which would end the water near T+22 s (estimate). The figures do not fully agree, though. A constant full flow would drain about 150,000 gal before the engines light, leaving about 270,000 gal, which is less than the 316,500 gal said to vaporise. Either the flow ramps up, or the vapour figure does not carry over from Pad 1. **Treat the T+22 s cut-off as adjustable.** What matters visually is firmer: from T-17 to T-3 s, fast white water leaves both trench ends with no billow and no fire.

## Steam goes out, cold vapour goes down

**Pad 2 makes two jets where Pad 1 made six.** On Flight 1 the exhaust split into six outward lobes between the mount's six legs ([arXiv 2403.10788](https://arxiv.org/pdf/2403.10788), measured from video). Pad 2 replaces those exits with a pair of openings ([NASASpaceflight](https://www.nasaspaceflight.com/2026/05/starship-flight-12-block-3-pad-2/), excerpt), and a viewer of Flight 12 described water and steam shooting out to the left and right ([Evolve First](https://www.evolvefirst.org/spacex/starship-flight-12-congratulations-spacex-as-version-3-gets-off-to-a-great-start), page). Two exits instead of six means each jet carries about three times the flow of one Pad 1 lobe (estimate). Expect two tall banks with a lower gap at the tower.

Two launches bracket the cloud's speed and height. On Flight 1, which had no deluge, the lobes reached **about 100 m high at their outer edges by T+5 s**, and the whole cloud stood about 260 m high at T+23 s ([arXiv 2403.10788](https://arxiv.org/pdf/2403.10788), measured). A seventh lobe near the centre was linked to the pad breaking up and should not be copied. On Shuttle flight STS-3, a tower about 400 m along the flame trench recorded air at 10.9 m/s at L+3 s, **34.6 m/s and 47 °C at L+7 s**, and 9.7 m/s at L+11 s ([NASA TP-2258](https://ntrs.nasa.gov/api/citations/19840006538/downloads/19840006538.pdf), measured every 4 s, so the peak may have been missed). The sideways burst is therefore violent and short. On STS-1 the cloud hung near the ground first, then its top rose at 6 to 9 m/s for about five minutes (same report, measured; its own summary says 5 to 6 m/s).

A size check supports the same scale. Turning 316,500 gal of water into steam gives about 2 million m³, equal to a half-sphere of roughly 100 m radius before any air mixes in (estimate).

Cold vapour behaves differently because it is dense and slow. Fog of this kind is moisture condensed from the surrounding air, and it stays low because it is cold ([PhysLink](https://www.physlink.com/education/askexperts/ae407.cfm), page). A parcel at 5 to 15 °C in 30 °C air is about 5 to 9 % denser than its surroundings, which suggests a fall of **1 to 3 m/s** down the hull once mixing is allowed for (estimate). After ignition a stronger effect takes over near the base. A NASA flow model of Shuttle liftoff shows air drawn toward the plumes at **17 to 35 m/s** and down into the exhaust holes ([NASA TFAWS 2006](https://tfaws.nasa.gov/TFAWS06/Proceedings/Aerothermal-Propulsion/Papers/TFAWS06-1011_Paper_Dougherty.pdf), modelled). No Starship measurement of this pull was found. High on the ship the pull is weak, so vapour there should keep sinking slowly and be left behind as the rocket climbs.

The same model gives the moment the picture changes. At about 20 m altitude the Shuttle plume grew wider than its hole and spilled over the deck (modelled). For Pad 2 the height is unknown, but the cause carries over. **Drive the change from two jets to an all-round cloud by rocket altitude, not by the clock.**

| Time | Reach along each side of the trench | Cloud height | Vapour at the vehicle |
|---|---|---|---|
| T-17 to T-3 s | Water jets only | Spray, no billow | Sinks at 1 to 3 m/s, drifts with wind |
| T-3 to T+0 s | Steam bursts, over 100 m/s near the mouths | 20 to 50 m, outside the mouths only | Drawn down and in; gone within about 20 m of the base 1 to 2 s after full thrust |
| T+5 s | 300 to 400 m | About 100 m, highest away from the pad centre | Upper wisps trail downward; steam starts to spill over the deck |
| T+10 s | Front slows to about 10 m/s | 130 to 180 m | Pull fades as the rocket leaves |
| T+20 s | Mostly wind drift | 200 to 260 m, base starting to lift | Gone |
| Later | Wind drift | Rises 5 to 9 m/s for minutes | None |

*Every value in this table is an **estimate**, set from the Flight 1 and Shuttle figures above. None is a Pad 2 measurement.*

Two smaller details add realism. Vibration and airflow shake ice off uninsulated tanks as white flakes ([Headed for Space](https://headedforspace.com/why-ice-forms-on-a-rocket/), page; a general statement with no Starship figure). A light fall from about T-1 to T+6 s is reasonable (estimate). A vapour cone belongs to near-sonic flight, not to liftoff, and should appear only briefly between about Mach 0.9 and 1.05 (estimate).

## Flame hides, then pressure waves show

**At T+0 most of the flame is out of sight in the trench.** The visible column can grow only as fast as the rocket climbs. FAA modelling puts the full booster plume at 197 to 262 m ([2019](https://www.faa.gov/sites/faa.gov/files/space/stakeholder_engagement/spacex_starship/Appendix_G_Exhaust_Plume_Calculations.pdf)) or 219 to 293 m for Raptor 2 ([2022](https://www.faa.gov/sites/faa.gov/files/2022-06/AppendixG_ExhaustPlumeCalculations.pdf)). Both are modelled and seen as excerpts, and both describe the length over which air mixes in, not visible flame. Informal eye estimates run from 180 to 240 m (excerpt). A visible length of about 180 to 260 m in free flight is a fair target (estimate).

Colour depends on where the gas is. Free Raptor exhaust carries almost no soot and is nearly transparent, violet near the nozzle and pink-orange further out ([BYT Engine Sims](https://esim.byt.tools/raptor/how-it-works/), page). In the trench it mixes with air, burns leftover fuel and is seen through steam. A bright yellow-orange base and a pale lilac-cream column are therefore compatible. The water cannot quench the fire: the propellant releases roughly 270 GW, while boiling the entire water flow takes about 106 GW (estimate). The steam itself should be white and lit orange from inside. The brown and grey of Flight 1 was sand and concrete.

The project's own Flight 16 clip gives the only frame measurements of the plume, and they come from the booster landing burn, not liftoff. Bright shock diamonds sit about 3.8, 3.4 and 3.2 m apart, and the first is about 2.4 m below the bells. Three or four are distinct before the plume turns to haze. These distances assume a 9 m engine ring and an unknown view angle, so they are minimums. Screen colours were about RGB (165,175,194) for the diamonds and (195,190,180) for the merged core, useful for hue but not brightness. At liftoff thrust, spacing of 4 to 5 m per engine is a reasonable setting (estimate). From far away, the 33 plumes also act like one engine with one large diamond pattern ([The War Zone](https://www.twz.com/starships-33-engines-created-the-mother-of-all-shock-diamonds), page).

### The waves are a train of arcs, not one ring

Footage of Flight 12 at 120 frames per second shows arcs spreading through the smoke, over the ground and into the air above. At normal speed they are hard to see ([TechEBlog](https://www.techeblog.com/starship-v3-supersonic-exhaust-shock-waves/), page, a popular article). Photographs of a Falcon 9 crossing the Sun give the geometry: the waves leave in a band about 30 degrees wide, centred **about 70 degrees from the exhaust direction**, from a stretch of plume 15 to 20 effective nozzle diameters below the engines ([Hart et al. 2025](https://doi.org/10.1121/2.0002001), measured). The predicted angle for Starship is 71 degrees ([Gee et al. 2025, JASA-EL](https://pubs.aip.org/asa/jel/article/5/2/023602/3337259/Starship-Super-Heavy-acoustics-Comparing-launch), modelled).

Scaled to Starship, that gives these settings, all **estimates**. Fronts move at about 350 m/s, or 5.8 m per frame at 60 fps. Visible crests are 10 to 30 m apart. The source lies 110 to 150 m below the engines, which in the first seconds means in the trench. With the exhaust turned sideways there, the fronts climb steeply from both trench ends. Once the plume points straight down, they travel outward and about 20 degrees below horizontal.

**White mist along the waves should be rare.** NASA saw condensation strengthen the visible overpressure wave on Artemis I, in humid night air ([Casiano 2024](https://ntrs.nasa.gov/citations/20240000001), observed). Air at 30 °C and 60 to 70 % humidity needs a pressure drop of about 8.5 to 12 kPa to reach its dew point, while air at 22 °C and 95 % needs only about 1 kPa (estimate). Extending the 1 km sound level back to 100 m gives about 4 kPa on average, with stronger peaks (estimate, and unreliable that close). On an ordinary afternoon, keep mist arcs within roughly 100 m of the plume and use faint shimmer and brightness changes beyond that. On a humid night they can reach much further.

Do not copy the Shuttle's single ignition blast. Its unprotected peak of 2.5 psi at the orbiter heat shield fell to about 0.25 psi once water was added ([NASA TM-82458](https://ntrs.nasa.gov/citations/19820011425), measured, the second value preliminary), and it came from solid boosters. No near-pad pressure has been published for any Starship flight.

## Sound arrives late, deep and crackling

**All measured levels come from Flights 5, 6 and 9, on Pad 1 with Raptor 2 engines.** Nothing has been published for Raptor 3 or Pad 2. Scaling by thrust adds only about 0.4 dB (estimate), but the effect of the trench on direction and loudness is unknown.

| Distance | Loudest 1-second level | Status | Travel delay at 343 m/s |
|---|---|---|---|
| 300 m | 156.5 dB | estimate, unreliable this close | 0.9 s |
| 1 km | 145.7 dB | measured, Flight 6 | 2.9 s |
| 2 km | 138 to 139 dB | graph, Flight 6 | 5.8 s |
| 5 km | 131.5 dB | measured, Flight 6 | 14.6 s |
| 10 km | 125.2 dB; Flight 6 nearly 3 dB lower | measured, Flight 5 | 29 s |
| 35.5 km | 119 dB (Flight 5), 96 dB (Flight 6) | graph | 103 s |

*Levels from [Gee et al. 2025](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf). Delays are calculated.*

Level falls about 6 dB for each doubling of distance out to 10 km, then weather takes over (measured). A single formula in that paper reproduces the data: level = 10·log10(0.0035 × F × 3200 / r²) + 117 dB, with F the thrust in newtons and r the slant distance in metres when the rocket is 20 degrees above the horizon. Because the strongest sound leaves at about 71 degrees from the plume, a listener 10 km away hears the peak from a rocket already about 3.4 km up ([Gee et al. 2025, JASA-EL](https://pubs.aip.org/asa/jel/article/5/2/023602/3337259/Starship-Super-Heavy-acoustics-Comparing-launch), measured and modelled). **The loudest moment therefore comes well after liftoff**, around T+55 to T+70 s at 10.5 km (graph). Compute the delay from the rocket's position when each sound was emitted, not from its current position.

The tone has two parts. The energy peak at 4 to 16 Hz is broad and lies below ordinary speakers, so generate 25 to 80 Hz energy with slow amplitude rumble to suggest it (estimate). Above it, one-third-octave levels on Flight 5 fall from about 110 dB at 16 Hz to 100 dB at 125 Hz, 85 dB at 1 kHz and 67 dB at 10 kHz, all at 10.5 km (graph). These are band levels, so apply the slope to pink noise, not white noise.

The second part is crackle: steep shocks strong enough to set off car alarms 10.1 km away on Flight 5 ([Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise), measured). At 10.5 km the waveform shows about **6 to 10 strong spikes per second**, irregularly spaced, each with a near-instant rise and a slower fall. Peaks reach 50 to 120 Pa and troughs only -30 to -65 Pa (graph). Falcon 9 crackle is higher in frequency, so Starship should sound slower and heavier ([Kellison et al. 2026](https://physics.byu.edu/docs/publication/12208), measured).

At the pad, play a broadband water roar from T-17 s, one fast engine swell from T-3 s, then building crackle (estimate). SpaceX says V3's larger fuel transfer tube lets all 33 engines start together ([SpaceX updates](https://www.spacex.com/updates)), so clearly stepped engine groups suit older flights better. A launch siren is unconfirmed: one was logged about 10 minutes before static fires in 2022 ([Everyday Astronaut](https://everydayastronaut.com/starship-orbital-launch-timeline-checklist/), page), but no source shows one in a launch countdown or at Pad 2.

For a booster catch, the sonic boom is the loudest event for distant listeners. On Flight 5 it reached about 0.34 kPa at 10.5 km as three quick shocks (measured), and the landing-burn roar followed almost at once with a peak level comparable to liftoff ([Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise), measured). V3 no longer drops its hot-stage ring, so leave out the second, weaker boom (estimate).

## Flight 12 sets the clock, Flight 16 the catch

The two flights need separate treatment. Flight 12 flew on 22 May 2026 with Booster 19 and Ship 39. It was the first V3 flight and the first from Pad 2. Its boostback was partial and the booster hit the Gulf hard ([SpaceX, Flight 12](https://www.spacex.com/launches/starship-flight-12)). **A faithful Flight 12 has no pad landing burn and no close boom.** Flight 16, on 21 and 22 December 2026, is the first V3 booster catch in the launch list ([Wikipedia](https://en.wikipedia.org/wiki/List_of_Starship_launches), page).

| Time | Event at the pad | Picture and sound | Status |
|---|---|---|---|
| T-50:00 | Poll: go for propellant load | First real SpaceX milestone | planned |
| T-37:30 to T-34:48 | Loading starts on both stages | Venting, frost bands grow | planned; look is estimate |
| T-21:30 | Engine chill | Vents near the engines | planned |
| T-2:50 / T-2:10 | Booster / ship loading complete | Vapour sinking down the hull | planned; look is estimate |
| T-0:30 | Go for launch | Flight director's call | planned |
| T-0:17 | Flame diverter water on | White water from both trench ends; roar begins | planned |
| T-0:03 | Engine start command | First light about T-2.5 to T-2 s, full thrust about T-0.3 s | command planned; the rest estimate |
| T+0 | Release | Steam banks grow outward; top deck water builds as the mount clears | planned; look is estimate |
| About T+10 s | Pad reflections stop shaping the sound | Free flame column growing | [Hart et al.](https://physics.byu.edu/docs/publication/12231), measured on Flight 6; look is estimate |

*Planned times are from [SpaceX, Flight 12](https://www.spacex.com/launches/starship-flight-12).*

| Flight event (planned, T+) | Flight 12 | Flight 16 |
|---|---|---|
| Max Q | 0:45 | 0:58 |
| Booster main engine cutoff | 2:22 | 2:18 |
| Hot staging | 2:24 | 2:20 |
| Boostback start / end | 2:30 / 3:30 | 2:25 / 3:02 |
| Booster landing burn start / end | 6:34 / 6:59 | 6:04 / 6:29 (catch) |
| Ship engine cutoff | 8:11 | 8:08 |
| Ship landing burn start | 1:05:06 | 22:31:51 |
| Ship touchdown / catch | 1:05:26 | 22:32:09 |

*From [SpaceX, Flight 12](https://www.spacex.com/launches/starship-flight-12) and [SpaceX, Flight 16](https://www.spacex.com/launches/starship-flight-16).* Flight 12 departed from its plan. Reported actual times include an engine out at T+1:42, boostback ending at T+2:49 and ship cutoff at T+9:13 ([Wikipedia](https://en.wikipedia.org/wiki/Starship_flight_test_12), page, partly marked as disputed there).

### Radio calls are known by order, not by second

No Flight 12 webcast transcript was found. The calls below are paraphrased from partial or automatic transcripts of other flights, and none carries an exact time.

| Order | Call, paraphrased | Heard on | Suggested time (estimate) |
|---|---|---|---|
| 1 | Flight director is go for launch, then the final count | [Flight 3](https://transcripts.cnn.com/show/ctw/date/2024-03-14/segment/01) | T-0:30 |
| 2 | Vehicle is pitching downrange | [Flight 6](https://transcripts.cnn.com/show/cg/date/2024-11-19/segment/02) | T+10 to T+15 s |
| 3 | Booster chamber pressure is normal | Flights 6 and [16](https://www.audioscrape.com/podcast/spacetime-your-guide-to-space-astronomy/episode/space-news-spacex-catches-starship-bepicolombos-stuck-sunshield-and-haumeas-hidden-layers-39273) | T+20 s |
| 4 | Power, avionics and telemetry are normal | Flights 3, 6 and [14](https://www.audioscrape.com/podcast/spacetime-your-guide-to-space-astronomy/episode/starship-test-flight-14-achieves-orbit-18189) | T+30 s |
| 5 | Passing max Q, then supersonic | [Flight 3](https://transcripts.cnn.com/show/ctw/date/2024-03-14/segment/01) | Planned max Q |
| 6 | Hot staging: booster down to five engines, ship lights six, stages separate, boostback under way | Flight 16 | T+2:18 to T+2:25 |
| 7 | Ship chamber pressure is good | Flight 6 | After boostback starts |
| 8 | Go for booster return; booster and tower are good | Flight 16 | During boostback and coast |
| 9 | Landing burn start, down to five engines, then three, then catch confirmed | Flights 14 and 16 | T+6:04 to T+6:29 |

Any call placed before T-50 min on a V3 countdown would be invented.

## Conclusion

The visible arcs and the audible crackle are the same thing: steep pressure fronts from the same stretch of plume. One shared generator could drive both, with the picture updated at once and the sound delayed by distance. That would make image and audio agree in a way that separate effects cannot. The cloud's change from two jets to a full ring, the top deck water and the growth of the flame column can likewise all follow one input, the rocket's altitude.

The biggest gap can be closed with footage, not more reading. A Pad 2 liftoff video with the tower in frame would give cloud height, front speed, trench-end flame length and engine order. The clips supplied so far do not help here: sampled every 2 to 8 seconds, they showed Starship landings and other rockets' liftoffs, but no Starship liftoff. Until such footage is measured, keep the cloud reach, top deck spray, water cut-off and engine stagger as adjustable settings. The trench's compass direction also needs a check against the project's own aerial data, because the two community models found disagree on trench width (15 m against 18 to 26 m) and use different axes ([model A](https://github.com/ram290476/starship-game/pull/78), [model B](https://github.com/CBL17/starship-blender/pull/45), page).
