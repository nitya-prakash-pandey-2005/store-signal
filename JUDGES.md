# For judges

Thank you for looking at Store Signal. This page gets you from install to the main idea in about 10 minutes.

## The idea in one line

Restaurant chains already have the help and the warning signs inside the chain. Store Signal connects them in Jira: one store's photo or voice note becomes a ticket, the same problem at several stores becomes one incident, and a nearby store sends what is missing.

## Install

**Store Signal is live in production.** [Install it on your site](https://developer.atlassian.com/console/install/422f3b60-a2d9-4a55-9fab-0a8e4567d95f?signature=AYABeA7yNJYcXs9krf%2BFClpmTxEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbQzG9DF%2F3Ya3AX7mdMYLAQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNidTCPqmDly%2FKf8QQIBEIA7A8HYzGWNo91AIL%2B6yNKQDmEn39e%2FM2L0OBOLfvjBq3eAK0RErNtusGMy%2BtkGfcOEavQ8yK2M8zw%2BU%2FcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGHaswS6aFuT9yX9AL%2BbFxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMJAJ%2FBH9UhwCGPf6bAgEQgDue9VNCLKZz0pMVSaGyMy4LCyejgbcY8tufPNSrm%2B0lAN6yIYImWrKMLePvJ60g1ykAiuywHwoFx4ZYFgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaCjmsJo3lc7rjMQXiwwTL4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyN5vgskpvQtGs8SrQCARCAO6GtNKRUo5MMuNGcSc720pbh0%2Bj1ANeb7w2e8XOIZ74vzscOI%2BXH%2F2xwYtCqblvLPmbCp96Mw9vc8E8UAgAAAAAMAAAQAAAAAAAAAAAAAAAAAJ0ogwdQczuHHWTLdd%2BECH%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADK66buX8kb%2FbcNavaJJvh6TwXpR62ru8Mc1X1jUdN6EXgJfspFUlt15%2F748%2B%2FDQ0ju0Mhp%2F9IreX9y1pBjC%2Bod35nE%3D&product=jira&product=confluence). You need a Jira site with a service project, and Rovo for the agent. Confluence is optional.

## 10 minute path

| Step | Where | What to look for |
| --- | --- | --- |
| 1 | **Apps > Store Signal** | Choose the service project, tick **Load the sample network** and click **Finish setup**. The map shows 120 stores around Chicago |
| 2 | The app on a phone | Choose **Lincoln Park** and tap **Take a photo** or **Speak**. A full ticket is made without a form |
| 3 | Report sour beef, batch `BE-203`, at Lincoln Park | A **Critical** ticket. Stores with BE-203 can no longer share beef |
| 4 | Report the same batch at **Wrigleyville** | Both tickets join into one chain-wide incident with a draft alert |
| 4a | Optional: the head office dashboard | The **Suspect lots** card names beef BE-203 and the 32 stores to warn. **Recall pack** downloads the regulator CSV |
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
| Which lot explains the reports, and who to warn | [`src/domain/trace.js`](src/domain/trace.js) |
| What goes in the recall CSV | [`src/domain/recall.js`](src/domain/recall.js) |
| Who may do what | [`src/domain/policy.js`](src/domain/policy.js) |
| Limits on amounts, notes and dates | [`src/domain/limits.js`](src/domain/limits.js) |

AI only reads photos, voice notes and unclear messages. Its answer must fit a fixed list, and the code checks every value again. AI cannot accept a transfer, send an alert or choose a candidate.

## Honest limits

- Brightfork Burgers, its stores, stock and costs are invented.
- On 20 fresh messages, the text rules alone read 13 right. With Gemini, as the app runs, 18 of 20 were right and all 4 food safety messages were caught (22 December 2026, free key, some calls throttled). Real photos and voice notes from stores are not measured yet.
- Stock comes from manual counts. A POS connection is on the roadmap, not in the app.
- Suspect lots and the recall pack are tested but not deployed to the live site yet. The recall CSV is a demo aid, not a compliance certification or legal advice.
- Photo and voice reading uses Gemini, outside Atlassian. Without a key, the app still understands simple messages and asks for anything missing.

More detail: [README](README.md), [architecture](docs/architecture.md), [security](SECURITY.md).
