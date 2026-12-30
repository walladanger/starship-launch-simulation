# Sound of a Starship launch, countdown and flight callouts

Research date: 30 December 2026. Figures are tagged:

- **[M]** measured or published value, given in the source text
- **[R]** read by eye off a published graph for these notes (about ±2 dB, ±2 s, ±10 % in pressure)
- **[C]** computed here from a published formula
- **[E]** estimate or inference; not in any source

Scope warnings:

- No published acoustic measurement was found for any V3 (Raptor 3, Pad 2) flight. All measured levels are from **Flights 5, 6 and 9** (V1/V2 vehicles, Pad 1). Treat V3 sound as scaled, not measured.
- Flight 12 is not the latest flight. Starship had flown 16 times by 22 December 2026.

## 1. Measured sound: levels, spectrum, crackle, time history, booms

### Takeaway
Maximum 1-second level is 145.7 dB at 1 km, 131.5 dB at 5 km and about 121-125 dB at 10 km. Energy peaks at 4-16 Hz, below most speakers, so the audible character comes from the 30 Hz-2 kHz slope plus shock "crackle". On a catch flight the loudest event for a distant listener is the booster's sonic boom (about 330 Pa at 10.5 km), followed at once by a landing burn about as loud as liftoff.

### Cited Findings

#### Level against distance (launch, unweighted maximum 1-s level)

| Distance | Level | Flight | Tag |
|---|---|---|---|
| 1 km | 145.7 dB | 6 | [M] |
| 1.7-2 km | about 138-139 dB | 6 | [R] |
| 3 km | about 135-136 dB | 6 | [R] |
| 5 km | 131.5 dB | 6 | [M] |
| 6 km | about 126 dB | 6 | [R] |
| 10 km | 125.2 dB | 5 | [M] |
| 10 km | nearly 3 dB lower than Flight 5 | 6 | [M] |
| 10.5 km | about 121 dB (Flights 5, 6), about 123 dB (Flight 9) | 5, 6, 9 | [M] |
| 20 km | 118-120 dB (Flight 5), 109-113 dB (Flight 6) | 5, 6 | [R] |
| 35.5 km | about 119 dB (Flight 5), about 96 dB (Flight 6) | 5, 6 | [R] |

— [Gee et al., ACOUSTICS 2025, text and Figs. 3 and 5](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)

- A-weighted maximum: about 126 dBA at 1 km, 119 at 2 km, 108 at 5 km, 101-106 at 10 km (one Flight 6 station about 92), 80-93 at 20 km, 76 (Flight 5) or 46 (Flight 6) at 35.5 km [R]. — [Gee et al. 2025, Fig. 5](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)
- Flight 5 text values: roughly 105 dBA at Port Isabel (~10 km), ~90 dBA at Laguna Vista (~20 km), 75-80 dBA in Brownsville (30-35 km) [M]. — [Gee et al. 2024, JASA Express Letters 4, 113601](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise)
- Decay is nearly spherical (6 dB per doubling) out to 10 km, then irregular because of weather [M]. — [Gee et al. 2025](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)
- Formula that fits the data: `OASPLmax = 10*log10(eta*F*U/r^2) + 117 dB`, with eta = 0.0035, F = thrust in N, U = 3200 m/s, r = slant distance in m to the rocket when it is 20° above the horizon. It gives 145.6 dB at 1 km, 132.2 at 5 km, 125.6 at 10 km. It includes +6 dB for hard ground and a 5 dB directivity peak [M]. — [Gee et al. 2025, Eq. 1](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)
- Weather alone changed the A-weighted level at 35.5 km by 34 dBA between Flights 5 and 6 [M]. — [Gee et al. 2025, JASA Express Letters 5, 023602](https://pubs.aip.org/asa/jel/article/5/2/023602/3337259/Starship-Super-Heavy-acoustics-Comparing-launch)
- Peak radiation is at 71° from the plume axis. For a listener 10 km away the loudest sound was emitted at about 3.4 km altitude; for 10-35.5 km listeners at about 3-10 km [M]. — [Gee et al. 2025, JASA-EL](https://pubs.aip.org/asa/jel/article/5/2/023602/3337259/Starship-Super-Heavy-acoustics-Comparing-launch)
- The total exposure equals the maximum level held for 13 s at 1 km and for 63 s at 35.5 km (Flight 6): short and sharp up close, long and drawn out far away [M]. — [Gee et al. 2025, JASA-EL](https://pubs.aip.org/asa/jel/article/5/2/023602/3337259/Starship-Super-Heavy-acoustics-Comparing-launch)

#### Spectrum

- At 10.5 km the one-third-octave peak is broad, between 4 and 16 Hz, on Flights 5, 6 and 9. A power-law decay follows, then a sharp knee near 10 kHz. The decay is steeper than the 10 dB per decade of ideal shock theory [M]. — [Gee et al. 2025](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)
- One-third-octave band levels at 10.5 km in the loudest period, dB re 20 µPa [R]:

| Band (Hz) | Flight 5 | Flight 6 | Flight 9 |
|---|---|---|---|
| 1 | 91 | 92 | 92 |
| 2 | 99 | 103 | 99 |
| 5 | 113 | 109 | 109 |
| 8 | 110 | 111 | 113 |
| 16 | 110 | 109 | 110 |
| 31.5 | 107 | 105 | 107 |
| 63 | 103 | 97 | 100 |
| 125 | 100 | 93 | 93 |
| 250 | 94 | 88 | 91 |
| 500 | 88 | 81 | 82 |
| 1000 | 85 | 73 | 78 |
| 2000 | 82 | 67 | 73 |
| 4000 | 76 | 63 | 68 |
| 8000 | 70 | 52 | 59 |
| 10000 | 67 | 46 | 56 |
| 16000 | 58 | 30 | 43 |

— [Gee et al. 2025, Fig. 6](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)

- Comparable rocket, SLS (Artemis I), 1.4-5.2 km: peak near 20 Hz, with 80-95 dB still present at 10 kHz because of the shocks [M]. — [Gee et al. 2023, JASA-EL 3, 023601](https://ibb.ch/publication/Noise/Space_Launch_System_acoustics-%20Far-field_noise_measurements_of_the_Artemis-I_launch.pdf)
- Comparable rocket, Falcon 9 at 0.75 km [M]: launch noise peaks at 20-30 Hz; ignition pressure pulse at 2-3 Hz with little above 100 Hz; flyback boom at about 3 Hz; single-engine landing burn at 70-80 Hz. Launch and boom spectra fall 10 dB per decade; landing noise falls faster above 2 kHz. — [Kellison et al., AIAA 2026-3443](https://physics.byu.edu/docs/publication/12208)
- Peak frequency scales inversely with effective plume diameter, D_eff = sqrt(number of engines) x nozzle diameter. Nine engines to one raises the peak about three times [M, Falcon 9]. — [Kellison et al. 2026](https://physics.byu.edu/docs/publication/12208)
- Directivity by frequency (Falcon 9): lowest frequencies peak at 10-30° from the plume, the main band at 60-75°, overall peak at 64° [M]. — [Kellison et al. 2026](https://physics.byu.edu/docs/publication/12208)

#### Crackle

- Starship launch noise contains numerous shocks, which cause the crackle. Shocks at peak launch noise set off car alarms 10.1 km away on Flight 5 [M]. — [Gee et al. 2025](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf); [Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise)
- Two-second waveforms at 10.5 km (Flights 5 and 9): roughly 6-10 strong spikes per second, irregularly spaced about 0.05-0.2 s apart. Each has a near-instant rise and a slower ramp down. Positive peaks are 50-120 Pa, troughs only -30 to -65 Pa [R]. — [Gee et al. 2025, Fig. 4](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)
- Crackle perception follows the skewness of the pressure time-derivative. Lower bounds: above 1 sporadic, above 3 continuous, above 9 intense crackle. Fitted rating: 20.4 + 20.8*log10(skewness) on a 0-50 scale [M, from F-35 noise]. Plain pressure skewness is a poor predictor. — [Gee et al. 2018, JASA 144, EL40](https://physics.byu.edu/docs/publication/3145)
- Falcon 9 shocks are notably higher in frequency than Starship's: Starship crackle is slower and heavier [M]. — [Kellison et al. 2026](https://physics.byu.edu/docs/publication/12208)

#### Time history at 10.5 km (running 1-s level)

Flight 5 [R]: silence until about T+28 s, then a jump to about 105 dB; 119 dB at T+45; dip to 117 at T+55; maximum about 122 at T+70; 117 at T+90; 112 at T+100; 105 at T+130; 100 at T+155; 95 at T+200; 90 at T+300. Flight 6 peaks at about T+55-65, Flight 9 at about T+62. — [Gee et al. 2025, Fig. 3](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)

- Unweighted level took 16-17 minutes to return to ambient on Flight 5, the A-weighted level about 350 s [M]. — [Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise)

#### Booster return and other booms

- Flight 5 booms, two separate events: the booster's boom, then the discarded hot-stage ring's boom [M]. — [Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise)
- Booster boom shape: three shocks ("triple boom") on Flight 5; 7.1 psf (0.34 kPa) at 10.5 km [M]. — [Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise)
- Average near 10 km about 450 Pa (9 psf) [M]. — [Gee et al. 2025](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf). The 2024 abstract says it exceeds 10 psf at 10 km; press reports say over 11 psf ([AOL reprint](https://www.aol.com/study-sonic-booms-spacex-launches-045900918.html)). The spread is between stations.
- Perceived level: about 125 dB at 10 km, 110 at 20 km, 91 at 35.5 km [M]. — [Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise)
- Sequence at 10.5 km, Flight 5: boom at about T+421 s (+330 / -245 Pa) [R]; landing-burn noise about T+423-430 with peaks near ±100 Pa [R]; weaker unexplained noise T+432-445 [M]; ring boom about T+466, about +30 / -20 Pa [R]. — [Gee et al. 2025, Fig. 4](https://www.acoustics.asn.au/conference_proceedings/AAS2025/papers/p126.pdf)
- Landing-burn peak level is comparable to maximum liftoff level, though only 13 engines then 3 are lit [M, Flight 5]. — [Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise)
- Offshore landing (Flight 6, booster about 35-40 km away), heard within 3 km of the pad: booster boom about T+487 s and ring boom about T+526 s, each only about 10-30 Pa [R]. A gas-release burst from the pad itself lasted about T+427-440 s, up to about 8 Pa at 1 km south [R]. — [Hart et al., POMA 56, 040010, Fig. 4](https://physics.byu.edu/docs/publication/12231)
- Waveform detail at 16.6 km, Flight 6 [R]: booster boom +14 Pa, then -15 Pa about 0.4 s later, then ripple from the landing burn. Ring boom is a clean N-wave, +23 to -19 Pa in about 0.45 s. — [Hart et al., Fig. 5](https://physics.byu.edu/docs/publication/12231)
- Ring boom maximum 0.70 psf (34 Pa) on Flight 5 [M]. — [Gee et al. 2024](https://pubs.aip.org/asa/jel/article/4/11/113601/3320807/Starship-super-heavy-acoustics-Far-field-noise)
- Why three shocks (Falcon 9 analysis): bow shock at the engine end, a middle shock from the grid fins merging with the low-pressure wave of the lower body, and a rear shock at the top end. — [Anderson & Gee 2025](https://pubs.aip.org/jel/article/5/2/023601/3335811)
- Within 1-2 km of the pad, launch noise is louder than the boom; beyond that the boom has the greater peak pressure [M, Falcon 9]. — [Kellison et al. 2026](https://physics.byu.edu/docs/publication/12208)
- The ship's return also gives one or more booms, described as brief and thunder-like. — [SpaceX updates](https://www.spacex.com/updates). FAA material as summarised by a search engine predicts up to 4 psf for these; the FAA document itself could not be opened. — [FAA final EA](https://www.faa.gov/media/94346)

### Inferences

- **V3 level offset: +0.4 dB** [C]. The formula with 80.8 MN instead of 74 MN gives 146.0 dB at 1 km, 140.0 at 2 km, 132.0 at 5 km.
- **Closer than 1 km is extrapolation** [C]: 152 dB at 500 m, 156.5 at 300 m, 166 at 100 m. The formula treats the rocket as a point, so it is unreliable at these distances.
- **Slopes for a synthesiser** [R]: rise about 30 dB/decade from 1 to 5 Hz; flat 5-16 Hz; Flight 5 falls about 10-12 dB/decade from 16 to 100 Hz, 15.5 from 100 Hz to 1 kHz, 18 from 1 to 10 kHz, then a steep cut. Flights 6 and 9 fall about 17-27 dB/decade above 100 Hz. As a check, summing the Flight 5 column gives 121 dB and about 97 dBA.
- **Convert to noise density**: these are one-third-octave band levels. A flat band level corresponds to pink noise (-3 dB/octave), so apply these slopes on top of pink noise, not white.
- **Closer means brighter** [E]: shift the peak towards 10-20 Hz and use about 10 dB/decade near the pad; use the Flight 6 slope for far or windy listeners.
- **Shock train recipe** [E]: random impulses at 6-10 per second, rise under 1 ms, decay 30-100 ms, positive-biased, target derivative skewness above 3 (continuous) and above 9 near the pad. At 10.5 km the crest factor is about 13 dB [C from R]. No derivative skewness value for Starship itself was found.
- **Landing burn pitch** [C]: relative to 33 engines, peak frequency rises 1.6 times for 13 engines, 2.6 for 5, 3.3 for 3. With a 6-10 Hz launch peak that is about 10-16, 16-26 and 20-33 Hz. The roar should rise in pitch as engines shut down.
- **No ring boom on V3** [E]: the hot stage is integrated and no longer dropped, so play one booster boom event only.
- **Playback**: the 4-16 Hz peak cannot be reproduced on ordinary speakers. Generate 25-80 Hz energy, slow amplitude rumble and saturation to suggest it. Real levels must be compressed heavily.

### Gaps
- No V3 / Raptor 3 / Pad 2 measurement, so the effect of the flame trench on direction and level is unknown.
- No Starship derivative-skewness value, no spectrum for the landing burn or boom, and no spectrum at 1 km was found.
- Sound arrival at 10.5 km reads about 22-28 s after "liftoff" against a 30.6 s travel time at 343 m/s. The time origins of the graph are unclear; use computed delays, not the graph's absolute times.
- The FAA noise appendix returned "403 Forbidden", so modelled contours and static-fire levels are missing.

## 2. Order and timing of sounds at the pad

### Takeaway
Pad 2 water starts at T-17 s, engine start command is at T-3 s, and release is at T-0. Every sound must reach the listener late, by distance divided by about 343 m/s.

### Cited Findings

| Time | Sound event | Flight | Source |
|---|---|---|---|
| T-37:30 on | Propellant loading; venting | 12 | [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12) |
| T-21:30 | Engine chill starts, booster and ship | 12 | [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12) |
| T-2:50, T-2:10 | Booster, then ship, loading complete | 12 | [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12) |
| T-0:17 | Flame diverter water on (Pad 2) | 12, 16 | [SpaceX Flight 16](https://www.spacex.com/launches/starship-flight-16) |
| T-0:10 | Flame deflector water on (Pad 1) | 11 | [SpaceX Flight 11](https://www.spacex.com/launches/starship-flight-11) |
| near T-0 | Top-deck deluge; full power once the rocket clears the mount | 12 | [NASASpaceflight](https://www.nasaspaceflight.com/2026/05/starship-flight-12-block-3-pad-2/) (read through a search summary only) |
| T-0:03 | Booster engine start command | 12, 16 | [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12) |
| T-0 | Release / liftoff | 12 | [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12) |

- BYU treats SpaceX's T0 as three seconds after ignition and likely the moment of release (Flight 6). It gives 343 ± 4 m/s as the fitted speed of sound that day. — [Hart et al.](https://physics.byu.edu/docs/publication/12231)
- Pad reflections and plume impingement affect the sound until roughly 10 s after launch, before the rocket clears the tower (Flight 6). — [Hart et al.](https://physics.byu.edu/docs/publication/12231)
- V3's larger fuel transfer tube lets all 33 engines start simultaneously. — [SpaceX, Introducing Starship V3](https://www.spacex.com/updates)
- Flight 13's 16 July 2026 attempt aborted at T-0 when four of 33 engines did not start: engine noise, then shutdown, no liftoff. — [Wikipedia, Flight 13](https://en.wikipedia.org/wiki/Starship_flight_test_13)
- Siren: in 2022 static-fire tests a siren sounded about 10 minutes before firing; separate pad-clear alarms were also logged. — [Everyday Astronaut log](https://everydayastronaut.com/starship-orbital-launch-timeline-checklist/)
- On Pad 1 (April 2023) the launch mount began venting at T-3 h. — [Everyday Astronaut log](https://everydayastronaut.com/starship-orbital-launch-timeline-checklist/)
- V3 pad vent valves are in a hardened bunker on the side of the launch mount, so venting sounds should come from there as well as from the vehicle. — [SpaceX updates](https://www.spacex.com/updates)

### Inferences

- Travel delay at 343 m/s [C]: 0.87 s at 300 m, 1.5 at 500 m, 2.9 at 1 km, 5.8 at 2 km, 14.6 at 5 km, 29 at 10 km. Recompute it every frame from the rocket's position at emission; the level then peaks well after liftoff.
- Suggested pad mix [E]: broadband water roar from T-17 s, then a 2-3 Hz ignition thump at about T-3 s (frequency from Falcon 9), then crackle building until T-0.
- With V3, ignition should sound like one fast swell, not the clearly stepped groups of earlier flights [E].
- Boom and landing burn: at 10.5 km on Flight 5 the boom and burn start arrive almost together. Burn start at T+390 s plus 30.6 s of travel is T+421 s, matching the boom [C]. Play the boom first, roar immediately after.
- Flight 12's flame diverter time supersedes the T-10 s used on Pad 1.

### Gaps
- No source gives engine-start spacing in milliseconds, or measured sound levels for the deluge, vents, chill or siren.
- No source confirms that a siren is used in a launch countdown or at Pad 2.
- Deluge flow is reported inconsistently by one blog site (350,000 gallons per firing; 650,000 gallons per minute in a test); neither was verified.

## 3. Countdown and flight callouts

### Takeaway
SpaceX's Flight 12 page gives a full plan from T-50 min to splashdown at T+1:05:26. For a tower catch use Flight 16, the first V3 booster catch, planned at T+6:29.

### Cited Findings

#### Countdown

| Event | Flight 11 (V2, Pad 1) | Flight 12 (V3, Pad 2) | Flight 16 (V3, Pad 2) |
|---|---|---|---|
| Poll: go for propellant load | T-1:15:00 | T-50:00 | T-50:00 |
| Ship oxygen load | T-46:10 | T-37:30 | T-36:05 |
| Booster oxygen load | T-35:52 | T-37:00 | T-35:53 |
| Booster methane load | T-41:15 | T-35:25 | T-33:55 |
| Ship methane load | T-53:00 | T-34:48 | T-34:54 |
| Engine chill, both stages | T-19:40 | T-21:30 | T-21:40 |
| Booster load complete | T-2:50 | T-2:50 | T-2:50 |
| Ship load complete | T-3:20 | T-2:10 | T-2:10 |
| Go for launch | T-0:30 | T-0:30 | T-0:30 |
| Water on | T-0:10 | T-0:17 | T-0:17 |
| Engine start | T-0:03 | T-0:03 | T-0:03 |

#### Flight plan (T+ h:mm:ss)

| Event | Flight 11 | Flight 12 | Flight 16 |
|---|---|---|---|
| Liftoff | 0:02 | 0:00 | 0:00 |
| Max Q | 1:02 | 0:45 | 0:58 |
| Booster main engine cutoff | 2:37 | 2:22 | 2:18 |
| Hot staging | 2:39 | 2:24 | 2:20 |
| Boostback start / end | 2:49 / 3:38 | 2:30 / 3:30 | 2:25 / 3:02 |
| Hot-stage ring jettison | 3:40 | none | none |
| Landing burn start / end | 6:20 / 6:36 | 6:34 / 6:59 | 6:04 / 6:29 (catch) |
| Ship engine cutoff | 8:58 | 8:11 | 8:08 |
| Orbital insertion burn | none | none | 25:56-26:16 |
| Payload deploy start / end | 18:28 / 25:33 | 17:37 / 27:15 | 34:47 / 1:15:10 |
| Relight / deorbit burn | 37:49 | 38:37 | 21:35:27-21:35:37 |
| Entry | 47:43 | 47:47 | 22:10:01 |
| Transonic / subsonic | 1:03:30 / 1:03:52 | 1:02:29 / 1:03:08 | 22:29:07 / 22:29:47 |
| Ship landing burn start | 1:05:58 | 1:05:06 | 22:31:51 |
| Flip | 1:06:00 | 1:05:08 | 22:31:52 |
| 3 to 2 engines / 2 to 1 | 1:06:09 / - | 1:05:17 / 1:05:24 | 22:32:01 / 22:32:08 |
| Touchdown or catch | 1:06:25 | 1:05:26 | 22:32:09 |

Both tables: [SpaceX Flight 11](https://www.spacex.com/launches/starship-flight-11), [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12), [SpaceX Flight 16](https://www.spacex.com/launches/starship-flight-16). SpaceX marks all times approximate; these are planned times.

#### Calls heard, paraphrased, in order

1. Flight director: go for launch. Then the final count. — Flight 3, [CNN transcript](https://transcripts.cnn.com/show/ctw/date/2024-03-14/segment/01)
2. Vehicle is pitching over to head downrange. — Flight 6, [CNN transcript](https://transcripts.cnn.com/show/cg/date/2024-11-19/segment/02)
3. Booster engine chamber pressure is normal. — Flights 6 and 16, [CNN](https://transcripts.cnn.com/show/cg/date/2024-11-19/segment/02), [SpaceTime podcast transcript](https://www.audioscrape.com/podcast/spacetime-your-guide-to-space-astronomy/episode/space-news-spacex-catches-starship-bepicolombos-stuck-sunshield-and-haumeas-hidden-layers-39273)
4. Booster and ship power, avionics and telemetry are normal. — Flights 3, 6 and 14, [SpaceTime, Flight 14](https://www.audioscrape.com/podcast/spacetime-your-guide-to-space-astronomy/episode/starship-test-flight-14-achieves-orbit-18189)
5. Passing max Q; on Flight 3, then supersonic. — [CNN, Flight 3](https://transcripts.cnn.com/show/ctw/date/2024-03-14/segment/01)
6. Hot staging coming up: booster drops to five engines, ship lights six; stages separate; boostback under way. — Flight 16, [SpaceTime](https://www.audioscrape.com/podcast/spacetime-your-guide-to-space-astronomy/episode/space-news-spacex-catches-starship-bepicolombos-stuck-sunshield-and-haumeas-hidden-layers-39273)
7. Ship chamber pressure good. — Flight 6, [CNN](https://transcripts.cnn.com/show/cg/date/2024-11-19/segment/02)
8. Go for booster return; booster and tower both good; trajectory normal. — Flight 16, [SpaceTime](https://www.audioscrape.com/podcast/spacetime-your-guide-to-space-astronomy/episode/space-news-spacex-catches-starship-bepicolombos-stuck-sunshield-and-haumeas-hidden-layers-39273)
9. Landing burn start; down to five engines, then three; catch confirmed. — Flights 14 and 16, same transcripts.

### Inferences

- For a T-2 h to T-14 s time-lapse, the first real SpaceX milestone is T-50 min on V3. Earlier calls would be invented.
- Suggested call offsets [E]: pitch call about T+10-15 s, chamber pressure about T+20, telemetry about T+30, max Q at the planned time.

### Gaps
- No Flight 12 webcast transcript was found. The calls above come from other flights, and the transcripts are automatic or partial.
- No source gives exact call times; no recording was played or downloaded.

## 4. What happened on Flight 12, and what changed on the vehicle

### Takeaway
Flight 12 (22 May 2026, Booster 19 and Ship 39, Pad 2) was the first V3 flight. The ship completed most of its mission on five engines; the booster's boostback failed and it hit the Gulf hard.

### Cited Findings

- Liftoff 22 May 2026, 5:30 p.m. CT, first V3 vehicle, first Raptor 3 flight, first launch from Pad 2. — [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12)
- The 21 May attempt was scrubbed after repeated holds at T-40 s; Elon Musk said a hydraulic pin holding the tower arm did not retract. — [Spaceflight Now](https://spaceflightnow.com/2026/05/21/live-coverage-spacex-to-launch-first-starship-version-3-rocket/)
- One booster engine shut down during ascent; the boostback was partial and ended early; the booster made a hard splashdown. — [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12)
- Reported detail (some of it marked disputed on the page): engine out at T+1:42; boostback ended T+2:49; only one engine relit for landing; impact at T+6:20 at about 1,450 km/h; one ship vacuum engine lost at T+3:10; ship cutoff late at T+9:13; relight skipped. — [Wikipedia, Flight 12](https://en.wikipedia.org/wiki/Starship_flight_test_12)
- The ship deployed 20 simulators and two modified Starlinks, then landed on two engines in the Indian Ocean. — [SpaceX Flight 12](https://www.spacex.com/launches/starship-flight-12)

Later flights, dates in UTC — [Wikipedia, launch list](https://en.wikipedia.org/wiki/List_of_Starship_launches):

| Flight | Date | Booster / ship | Booster | Ship |
|---|---|---|---|---|
| 13 | 24 Jul 2026 | B20 / S40 | lost in Gulf | controlled, ocean |
| 14 | 28 Sep 2026 | B21 / S41 | controlled, Gulf | controlled, ocean |
| 15 | 13 Nov 2026 | B22 / S42 | catch called off, Gulf | caught, Pad 2 |
| 16 | 21-22 Dec 2026 | B23 / S43 | caught, Pad 2 | caught, Pad 2 |

V3 changes that matter for a model:

- Three grid fins instead of four, each 50 % larger, set lower on the booster, with a new catch point; shaft and actuator are inside the fuel tank. — [SpaceX updates](https://www.spacex.com/updates)
- Fin spacing is 90 / 90 / 180 degrees; two fins carry the lift and catch points. — [Wikipedia, Super Heavy](https://en.wikipedia.org/wiki/SpaceX_Super_Heavy)
- Integrated hot stage replaces the throwaway ring; the booster's front dome is exposed to the ship's engines. — [SpaceX updates](https://www.spacex.com/updates)
- No individual engine shrouds. Shielding sits between engines and around the steering hardware of the inner 13. — [SpaceX updates](https://www.spacex.com/updates)
- Booster has two separate propellant connections, one methane and one oxygen. — [SpaceX updates](https://www.spacex.com/updates)
- Raptor 3 thrust: 250 tf sea-level, 275 tf vacuum. — [SpaceX updates](https://www.spacex.com/updates)
- Booster 72.3 m tall, 80.8 MN total thrust. — [Wikipedia, Super Heavy](https://en.wikipedia.org/wiki/SpaceX_Super_Heavy). Full stack about 124 m. — [Spaceflight Now](https://spaceflightnow.com/2026/05/21/live-coverage-spacex-to-launch-first-starship-version-3-rocket/)
- Pad 2: two-way flame diverter, top-deck flame deflector, shorter electric-driven chopsticks, ship connection arm swings farther away at launch. — [SpaceX updates](https://www.spacex.com/updates)

### Inferences

- A faithful Flight 12 simulation has no booster landing burn at the pad and no close boom. For the dramatic boom, burn and catch, use the Flight 16 profile with Flight 5 sound measurements.
- Flight 12's planned max Q (T+0:45) is earlier than on Flights 11 and 16 (about T+1:00); keep the figure for the flight being shown.

### Gaps
- NASASpaceflight.com and Space.com pages could not be opened from this computer, so their detail comes only through search summaries.
- The Flight 12 booster boom and impact were not found in any acoustic publication.
