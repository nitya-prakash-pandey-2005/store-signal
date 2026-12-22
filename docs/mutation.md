# Mutation testing

## Full run (every candidate mutant, no sampling)

- Command: `node scripts/mutation.mjs --max 2000 --survivors ../mut-full.json`, run through the laptop memory guard (`guarded-run.ps1`).
- Started 2026-12-22 20:42:40 UTC (2026-12-23 02:12:40 IST). Node v24.22.1. Runtime 1659 s (27 min 39 s).
- Scope: all 35 files in `src/domain/*.js`. `--max 2000` is above the 739 candidates, so every mutant was run. None were sampled out.
- Results: **739 mutants, 690 killed, 49 survived**, 0 invalid (did not parse), 0 timed out. Of the 49 survivors, **8 are equivalent** (listed below with reasons) and 41 were real survivors.
- **Score, killed / total: 690 / 739 = 93.36%.**
- **Score, killed / (total - equivalent): 690 / 731 = 94.39%.**
- No test file was excluded for failing on unmutated code.
- Percentages are cut after two decimals, never rounded up.

### Follow-up targeted run (after the full run)

The full run showed 9 real survivors in `alerts.js`, `catalogue.js`, `reading.js`, `summary.js` and `trace.js`. We added tests for them, then re-ran every mutant of those five files:

- Command: `node scripts/mutation.mjs --max 2000 --files alerts.js,catalogue.js,reading.js,summary.js,trace.js --report none --survivors ../mut-recheck.json`
- Started 2026-12-22 21:12:17 UTC. Runtime 319 s. 137 mutants, 133 killed, 4 survived. All 4 survivors are equivalent mutants from the list below.
- Combined result (full run, with those five files replaced by the re-run): **699 / 739 = 94.58%** killed / total, and **699 / 731 = 95.62%** killed / (total - equivalent). 40 survivors remain: 8 equivalent and 32 real.
- This combined figure is not one single run. A single full run with all the new tests gives 690 / 739.

## Per file

"Full run" columns come from the single full run. The last column shows the five re-run files: killed / real survivors left.

| File | Test files | Mutants | Killed | Survived | Equivalent | Real survivors | Killed / total | Killed / (total - equiv.) | After re-run |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `activity.js` | 2 | 3 | 3 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `alerts.js` | 23 | 27 | 26 | 1 | 0 | 1 | 96.29% | 96.29% | 27 / 0 real |
| `briefing.js` | 6 | 27 | 26 | 1 | 1 | 0 | 96.29% | 100.00% | same |
| `calendar.js` | 9 | 11 | 11 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `catalogue.js` | 65 | 28 | 26 | 2 | 1 | 1 | 92.85% | 96.29% | 27 / 0 real |
| `costs.js` | 12 | 7 | 7 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `demo.js` | 2 | 9 | 9 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `errors.js` | 59 | 0 | 0 | 0 | 0 | 0 | - | - | same |
| `geo.js` | 25 | 16 | 15 | 1 | 1 | 0 | 93.75% | 100.00% | same |
| `guides.js` | 5 | 5 | 5 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `hiring.js` | 14 | 29 | 29 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `incidents.js` | 23 | 22 | 22 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `insights.js` | 6 | 34 | 33 | 1 | 0 | 1 | 97.05% | 97.05% | same |
| `inventory.js` | 35 | 51 | 45 | 6 | 2 | 4 | 88.23% | 91.83% | same |
| `limits.js` | 49 | 19 | 19 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `maintenance.js` | 14 | 31 | 31 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `matching.js` | 21 | 24 | 24 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `media.js` | 3 | 5 | 5 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `mywork.js` | 5 | 13 | 10 | 3 | 0 | 3 | 76.92% | 76.92% | same |
| `operations.js` | 2 | 14 | 14 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `parse.js` | 13 | 48 | 46 | 2 | 0 | 2 | 95.83% | 95.83% | same |
| `policy.js` | 27 | 6 | 6 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `privacy.js` | 7 | 95 | 80 | 15 | 0 | 15 | 84.21% | 84.21% | same |
| `problems.js` | 32 | 8 | 8 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `queue.js` | 7 | 17 | 17 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `reading.js` | 10 | 18 | 16 | 2 | 0 | 2 | 88.88% | 88.88% | 18 / 0 real |
| `recall.js` | 2 | 30 | 24 | 6 | 0 | 6 | 80.00% | 80.00% | same |
| `requests.js` | 33 | 17 | 17 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `safety.js` | 28 | 8 | 8 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `search.js` | 18 | 1 | 1 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `severity.js` | 40 | 25 | 24 | 1 | 0 | 1 | 96.00% | 96.00% | same |
| `steps.js` | 11 | 0 | 0 | 0 | 0 | 0 | - | - | same |
| `storemap.js` | 2 | 27 | 27 | 0 | 0 | 0 | 100.00% | 100.00% | same |
| `summary.js` | 11 | 7 | 6 | 1 | 0 | 1 | 85.71% | 85.71% | 7 / 0 real |
| `trace.js` | 5 | 57 | 50 | 7 | 3 | 4 | 87.71% | 92.59% | 54 / 0 real |
| **Total** | | **739** | **690** | **49** | **8** | **41** | **93.36%** | **94.39%** | **699 killed, 32 real survivors** |

`errors.js` and `steps.js` have no mutable operators, so they have 0 mutants. `policy.js` had 6 candidates because another change to it was in the working tree during this run.

## Equivalent mutants (8)

These mutants cannot change any observable behaviour, so no honest test can kill them. They count as survivors in "killed / total" and are left out of "killed / (total - equivalent)".

| Location | Mutant | Why it is equivalent |
| --- | --- | --- |
| `briefing.js:13` | `e.minimum > 0` to `>= 0` | The two differ only when the minimum is 0 and the quantity is below 0. Stock never goes below 0: `recordCount` refuses negative counts, `dispatch` refuses to send more than the shelf holds, and `giveBack` stops at 0. |
| `geo.js:11` | `Math.min(1, ...)` to `Math.min(2, ...)` | In exact maths, `h` is at most `(1 + cos(lat1 + lat2)) / 2`, so at most 1. Rounding can push `h` 1 unit (ULP) above 1, but `Math.sqrt` of that value rounds back to exactly 1. A search of 13 000 antipodal pairs found no `sqrt(h)` above 1. |
| `inventory.js:66` | `quantity: 0` to `1` in the default entry of `recordCount` | The counted `quantity` always overwrites this field (`{ ...entry, quantity, ... }`). |
| `inventory.js:71` | `minimum ?? 0` to `?? 1` in `checkMost` | The value changes only when `quantity` is below 1. The smallest limit is 100, so 0 and 1 give the same check. |
| `catalogue.js:50` | `best?.length ?? 0` to `?? 1` | Every normalised catalogue name, key and alias is at least 3 characters, so `needle.length > 0` and `> 1` are always both true. |
| `trace.js:94` | `Math.max(byStore.size, 1)` to `Math.max(byStore.size, 2)` | `chainSize` is used only for `spread` of listed suspects. A listed suspect is held by 2 or more reporting stores, so `byStore.size` is already 2 or more. |
| `trace.js:164` (2 mutants) | sort fallback `?? 0` to `?? 1` (left and right) | The fallback is used only when a move has neither a sent time nor a received time. Every real key is an epoch time in ms, far above 1, so 0 and 1 sort the same against real keys. Two fallback moves tie in both versions. |

## Real survivors left (32, after the follow-up run)

These are missing tests. They are not equivalent.

| Location | Mutant(s) | What a test would need |
| --- | --- | --- |
| `privacy.js:37, 40, 42, 71, 74, 80` | 15 mutants: JPEG/WebP parser bounds (`at + 4 <= length`, `at + 5`, `length < 12`, `at + 8 <= length`, `chunk.length > 8`, and the `&&`/`||` swaps on the same lines) | Handmade JPEG/WebP byte buffers that end exactly at a segment or chunk header, have fill bytes at the end, or have a VP8X chunk of exactly 8 bytes. We did not analyse these one by one for equivalence. Some may be equivalent. |
| `recall.js:118, 119, 121, 134` | 6 mutants: `quantity > 0` (2), `batches[0]`, `inTransit && to === id`, the singular "1 store has" (2) | Recall export rows for a shelf at 0 or 1, a single-batch shelf, an in-transit move to another store, and exactly one store with no location. |
| `inventory.js:22, 29, 46` | 4 mutants: `reserved ?? 0` in `reserve` and `release`, and `minimum: 0`/`reserved: 0` in the default entry of `receive` | `reserve`/`release` on an entry with no `reserved` field. `receive` of a new item must start with minimum 0 and reserved 0. |
| `mywork.js:17, 19, 25` | 3 mutants: `&&` to `\|\|` | A request at APPROVED or on loan that belongs to another store must not appear in my tasks. A head office task must not appear for a manager. |
| `parse.js:95` | 2 mutants: `quantity > 0` (to `>= 0`, and `0` to `1`) | A shortage with quantity 0 must still ask for a quantity. A shortage with quantity 1 must not. |
| `insights.js:11` | 1 mutant: `localeCompare(String(b[0]))` to `String(b[1])` | The tie order by name for equal counts in a case where comparing against the count string gives another order. |
| `severity.js:24` | 1 mutant: `entry.minimum ?? 0` to `?? 1` | A stock entry with no `minimum` field and 0 left. |

## New tests written for this run

`test/briefing.mutation.test.js` (8), `test/calendar.mutation.test.js` (6), `test/guides.mutation.test.js` (9), `test/insights.mutation.test.js` (5), `test/maintenance.mutation.test.js` (7), `test/media.mutation.test.js` (5), `test/demo.mutation.test.js` (4), `test/domain-boundaries.mutation.test.js` (17). That is 61 tests. Each one checks behaviour stated in the code or its comments, for example:

- the exact 345 KB (353 280 byte) upload limit, with one byte over refused;
- the 24-hour briefing window, and events that end exactly at now;
- 30 and 60 minute agenda slots;
- the 60-minute clash window for service visits, and the 14-day "soon" limit;
- BRF2 to BRF99 demo keys, and the 5-row and 10-row caps;
- the median for odd and even counts;
- strict map borders;
- singular and plural wording in trace explanations.

Before these tests, the targeted files scored as follows (all mutants, same tester, before the new tests): briefing 11/27, calendar 2/11, guides 2/5, insights 6/34, maintenance 15/31, media 2/5, demo 6/9, storemap 9/27, operations 11/14, summary 4/7, costs 6/7, geo 15/16. The previous report was a sampled run: 79 of 105 sampled mutants (75.2%) out of 697 candidates on 2026-12-22. It is not directly comparable with this full run.

## Method

- Home-grown, dependency-free mutation tester (`scripts/mutation.mjs`), not Stryker. The operator set is limited, so the score covers these operators only.
- Operators:
  - `===`/`!==` (and `==`/`!=`) swap;
  - `<`/`<=` and `>`/`>=` swap;
  - `&&`/`||` swap;
  - binary `+`/`-` swap (string concatenation skipped);
  - `true`/`false` flip;
  - `return <boolean expression>` negated;
  - unary `!` dropped;
  - numeric literal `n` to `n+1`.
- Comments, string bodies, template text and regex literals are masked before searching, so mutants only touch code.
- Each mutant runs in a temp copy of the repo. The real `src/` and `test/` are never changed.
- A mutant that fails `node --check` is invalid and excluded.
- Only test files that import the mutated module, directly or transitively, are run.
- Results: non-zero exit = killed; zero exit = survived; over the 10 s timeout = counted as killed. Mutants run one at a time, with `--test-concurrency=4`.
- Each test file is first run on unmutated code. A test file that already fails is excluded.
- Options:
  - `--max N` (sample cap; use 2000 for a full run);
  - `--files a.js,b.js` (alias of `--only`);
  - `--report path|none`;
  - `--survivors file.json` (every survivor, not only the 20 shown);
  - `--timeout ms`;
  - `--concurrency n`;
  - `--keep`.
