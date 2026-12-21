# For judges

Thank you for looking at Store Signal. This page gets you from install to the main idea in about 10 minutes.

## The idea in one line

Restaurant chains already have the help and the warning signs inside the chain. Store Signal connects them in Jira: one store's photo or voice note becomes a ticket, the same problem at several stores becomes one incident, and a nearby store sends what is missing.

## Install

The install link is added here after the production deploy. You need a Jira site with a service project, and Rovo for the agent. Confluence is optional.

## 10 minute path

| Step | Where | What to look for |
| --- | --- | --- |
| 1 | **Apps > Store Signal** | Choose the service project, tick **Load the sample network** and click **Finish setup**. The map shows 120 stores around Chicago |
| 2 | The app on a phone | Choose **Lincoln Park** and tap **Take a photo** or **Speak**. A full ticket is made without a form |
| 3 | Report sour beef, batch `BE-203`, at Lincoln Park | A **Critical** ticket. Stores with BE-203 can no longer share beef |
| 4 | Report the same batch at **Wrigleyville** | Both tickets join into one chain-wide incident with a draft alert |
| 5 | The incident | Edit and send the alert. The progress bar counts the stores that confirm |
| 6 | The Lincoln Park ticket panel | **Ask for a replacement**: Old Town is asked for 6 lb, 1.1 miles away |
| 7 | Rovo chat, agent **Store Signal** | Ask `What do I have to do now?` and `Lincoln Park needs 5 lb of beef by 6 PM` |
| 8 | **Hiring** and **Calendar** | A candidate moves to an interview with a Meet link, then to a first week plan in Confluence |

No Jira site at hand? These run in seconds, with no key:

| Command | What it shows |
| --- | --- |
| `npm run story` | Steps 3 to 6 on the sample chain, with the numbers |
| `npm run accuracy -- --fresh` | 20 manager messages the rules were not fixed for: 13 read right |
| `npm run redteam` | Red team test: 30 prompt injection messages, 90 runs, 0 got through |

The local preview, `npm --prefix static/dashboard run dev`, shows every page.

## Where the decisions are made

| Decision | File |
| --- | --- |
| Severity of each problem type | [`src/domain/problems.js`](src/domain/problems.js), [`src/domain/severity.js`](src/domain/severity.js) |
| When reports become one incident | [`src/domain/incidents.js`](src/domain/incidents.js) |
| Which store is asked, and which are skipped | [`src/domain/matching.js`](src/domain/matching.js) |
| Who may do what | [`src/domain/policy.js`](src/domain/policy.js) |
| Limits on amounts, notes and dates | [`src/domain/limits.js`](src/domain/limits.js) |

AI only reads photos, voice notes and unclear messages. Its answer must fit a fixed list, and the code checks every value again. AI cannot accept a transfer, send an alert or choose a candidate.

## Honest limits

- Brightfork Burgers, its stores, stock and costs are invented.
- Without AI, the text rules read 13 of 20 fresh messages right, in English only. We have not yet published the number with Gemini, or for real photos and voice notes.
- Stock comes from manual counts. A POS connection is on the roadmap, not in the app.
- Photo and voice reading uses Gemini, outside Atlassian. Without a key, the app still understands simple messages and asks for anything missing.

More detail: [README](README.md), [architecture](docs/architecture.md), [security](SECURITY.md).
