# Mutation testing

Run on 2026-12-22 with `node scripts/mutation.mjs --max 9 --only trace,severity,recall` (Node v24.22.1, runtime 34 s).

**Mutation score: 8/9 = 88.9%** of valid sampled mutants in `src/domain/*.js` were killed by the test suite.
112 candidate mutants were found; 9 were sampled and run, 0 of them did not parse and are excluded, 0 timed out (counted as killed).

| File | Test files | Candidates | Sampled | Killed | Survived | Invalid | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `recall.js` | 2 | 30 | 3 | 3 | 0 | 0 | 100.0% |
| `severity.js` | 36 | 25 | 3 | 3 | 0 | 0 | 100.0% |
| `trace.js` | 4 | 57 | 3 | 2 | 1 | 0 | 66.7% |
| **Total** | | 112 | 9 | 8 | 1 | 0 | **88.9%** |

## Surviving mutants (1 of 1, spread across files)

Each one is a code change the tests did not notice. Some may be equivalent mutants (the change does not alter behaviour), so not every survivor is a missing test.

| Location | Operator | Original | Mutant |
| --- | --- | --- | --- |
| `src/domain/trace.js:140` | number | `1` | `2` |

## Method

- Home-grown, dependency-free mutation tester (`scripts/mutation.mjs`), not Stryker. It uses a sampled set of operators, so the score is an estimate, not an exhaustive result.
- Operators: `===`/`!==` (and `==`/`!=`) swap, `<`/`<=` and `>`/`>=` swap, `&&`/`||` swap, binary `+`/`-` swap (string concatenation skipped), `true`/`false` flip, `return <boolean expression>` negated, unary `!` dropped, numeric literal `n` to `n+1`.
- Comments, string bodies, template text and regex literals are masked before searching, so mutants only touch code.
- Sampling is deterministic: an even quota per file, then evenly spaced mutants by source position within each file (cap 9).
- Each mutant runs in a fresh temp copy of the repo; the real `src/` and `test/` are never modified. A mutant that fails `node --check` is invalid and excluded. Only test files that import the mutated module directly or transitively are run. Non-zero exit = killed; zero exit = survived; over the timeout = counted as killed.
- Per-mutant timeout 10 s; mutants run one at a time with `--test-concurrency=4`.
- Each test file is first run on unmutated code; a test file that already fails is excluded (it would "kill" every mutant). If the remaining set still fails, the module is skipped rather than reported as killed.
- Test files excluded in this run because they failed on unmutated code: none.
