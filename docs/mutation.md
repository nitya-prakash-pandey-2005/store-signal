# Mutation testing

Run on 2026-12-22 (UTC) with `node scripts/mutation.mjs --max 105` (Node v24.22.1, runtime 280 s).

**Mutation score: 79/105 = 75.2%** of valid sampled mutants in `src/domain/*.js` were killed by the test suite.
697 candidate mutants were found; 105 were sampled and run, 0 of them did not parse and are excluded, 0 timed out (counted as killed).

| File | Test files | Candidates | Sampled | Killed | Survived | Invalid | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `activity.js` | 1 | 3 | 3 | 2 | 1 | 0 | 66.7% |
| `alerts.js` | 22 | 27 | 4 | 4 | 0 | 0 | 100.0% |
| `briefing.js` | 5 | 27 | 4 | 1 | 3 | 0 | 25.0% |
| `calendar.js` | 7 | 11 | 4 | 1 | 3 | 0 | 25.0% |
| `catalogue.js` | 58 | 28 | 4 | 4 | 0 | 0 | 100.0% |
| `costs.js` | 11 | 7 | 4 | 3 | 1 | 0 | 75.0% |
| `demo.js` | 1 | 9 | 4 | 2 | 2 | 0 | 50.0% |
| `errors.js` | 51 | 0 | 0 | 0 | 0 | 0 | -% |
| `geo.js` | 23 | 16 | 4 | 3 | 1 | 0 | 75.0% |
| `guides.js` | 4 | 5 | 4 | 1 | 3 | 0 | 25.0% |
| `hiring.js` | 11 | 29 | 3 | 3 | 0 | 0 | 100.0% |
| `incidents.js` | 22 | 22 | 3 | 3 | 0 | 0 | 100.0% |
| `insights.js` | 5 | 34 | 3 | 1 | 2 | 0 | 33.3% |
| `inventory.js` | 33 | 51 | 3 | 2 | 1 | 0 | 66.7% |
| `limits.js` | 42 | 19 | 3 | 3 | 0 | 0 | 100.0% |
| `maintenance.js` | 9 | 31 | 3 | 1 | 2 | 0 | 33.3% |
| `matching.js` | 20 | 24 | 3 | 3 | 0 | 0 | 100.0% |
| `media.js` | 2 | 5 | 3 | 1 | 2 | 0 | 33.3% |
| `mywork.js` | 5 | 13 | 3 | 3 | 0 | 0 | 100.0% |
| `operations.js` | 1 | 14 | 3 | 2 | 1 | 0 | 66.7% |
| `parse.js` | 13 | 48 | 3 | 3 | 0 | 0 | 100.0% |
| `policy.js` | 25 | 5 | 3 | 3 | 0 | 0 | 100.0% |
| `privacy.js` | 6 | 54 | 3 | 3 | 0 | 0 | 100.0% |
| `problems.js` | 29 | 8 | 3 | 3 | 0 | 0 | 100.0% |
| `queue.js` | 7 | 17 | 3 | 3 | 0 | 0 | 100.0% |
| `reading.js` | 9 | 18 | 3 | 2 | 1 | 0 | 66.7% |
| `recall.js` | 2 | 30 | 3 | 3 | 0 | 0 | 100.0% |
| `requests.js` | 30 | 17 | 3 | 3 | 0 | 0 | 100.0% |
| `safety.js` | 27 | 8 | 3 | 3 | 0 | 0 | 100.0% |
| `search.js` | 17 | 1 | 1 | 1 | 0 | 0 | 100.0% |
| `severity.js` | 36 | 25 | 3 | 3 | 0 | 0 | 100.0% |
| `steps.js` | 10 | 0 | 0 | 0 | 0 | 0 | -% |
| `storemap.js` | 1 | 27 | 3 | 2 | 1 | 0 | 66.7% |
| `summary.js` | 10 | 7 | 3 | 2 | 1 | 0 | 66.7% |
| `trace.js` | 4 | 57 | 3 | 2 | 1 | 0 | 66.7% |
| **Total** | | 697 | 105 | 79 | 26 | 0 | **75.2%** |

## Surviving mutants (20 of 26, spread across files)

Each one is a code change the tests did not notice. Some may be equivalent mutants (the change does not alter behaviour), so not every survivor is a missing test.

| Location | Operator | Original | Mutant |
| --- | --- | --- | --- |
| `src/domain/activity.js:13` | number | `8` | `9` |
| `src/domain/briefing.js:7` | number | `1000` | `1001` |
| `src/domain/calendar.js:5` | number | `1000` | `1001` |
| `src/domain/costs.js:6` | number | `0` | `1` |
| `src/domain/demo.js:14` | number | `2` | `3` |
| `src/domain/geo.js:11` | number | `1` | `2` |
| `src/domain/guides.js:130` | arithmetic | `+` | `-` |
| `src/domain/insights.js:16` | number | `2` | `3` |
| `src/domain/inventory.js:66` | number | `0` | `1` |
| `src/domain/maintenance.js:5` | number | `60` | `61` |
| `src/domain/media.js:4` | number | `345` | `346` |
| `src/domain/operations.js:31` | logical | `&&` | `\|\|` |
| `src/domain/reading.js:49` | number | `60` | `61` |
| `src/domain/storemap.js:18` | relational | `>` | `>=` |
| `src/domain/summary.js:14` | equality | `===` | `!==` |
| `src/domain/trace.js:140` | number | `1` | `2` |
| `src/domain/briefing.js:30` | logical | `&&` | `\|\|` |
| `src/domain/calendar.js:12` | number | `30` | `31` |
| `src/domain/demo.js:14` | number | `100` | `101` |
| `src/domain/guides.js:130` | number | `1` | `2` |

## Method

- Home-grown, dependency-free mutation tester (`scripts/mutation.mjs`), not Stryker. It uses a sampled set of operators, so the score is an estimate, not an exhaustive result.
- Operators: `===`/`!==` (and `==`/`!=`) swap, `<`/`<=` and `>`/`>=` swap, `&&`/`||` swap, binary `+`/`-` swap (string concatenation skipped), `true`/`false` flip, `return <boolean expression>` negated, unary `!` dropped, numeric literal `n` to `n+1`.
- Comments, string bodies, template text and regex literals are masked before searching, so mutants only touch code.
- Sampling is deterministic: an even quota per file, then evenly spaced mutants by source position within each file (cap 105).
- Each mutant runs in a fresh temp copy of the repo; the real `src/` and `test/` are never modified. A mutant that fails `node --check` is invalid and excluded. Only test files that import the mutated module directly or transitively are run. Non-zero exit = killed; zero exit = survived; over the timeout = counted as killed.
- Per-mutant timeout 10 s; mutants run one at a time with `--test-concurrency=4`.
- Each test file is first run on unmutated code; a test file that already fails is excluded (it would "kill" every mutant). If the remaining set still fails, the module is skipped rather than reported as killed.
- Test files excluded in this run because they failed on unmutated code: none.
