# Changelog

All notable changes to Store Signal are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Architecture diagram in Mermaid, so GitHub draws it from text.
- Contributing guide, security policy, issue forms and a pull request template.
- Weekly dependency checks with Dependabot.
- A page for judges, a measured beef story with `npm run story`, and a README laid out around it.
- `npm run accuracy`: 50 manager messages and 20 fresh ones, with honest scores.
- `npm run redteam`: a red team test in 8 kinds with 30 prompt injection messages in 90 runs, and a check that sees real harm.
- The text rules now read moldy, slimy and past its date as food safety, and fryer oil as oil.
- Security: a ticket read by AI now acts only for a store its reporter runs (or for head office). Anything else is parked with a comment and nothing is saved.
- Full mutation run: 690 of 739 mutants caught (93%), with tests for briefing, calendar, guides, insights, maintenance, media and demo.
- Website: a section listing all sixteen problems Store Signal solves.
- Suspect lots: the head office page ranks the lots that explain recent food safety reports and lists the stores that hold them but have not reported. Recall pack: a CSV for one lot with shipping and receiving rows from store-to-store transfers, columns after the FSMA 204 Key Data Elements, and a list of missing facts. Demo aid, not a compliance certification. Tests now number 3,315.

## [0.1.0] - 2026-12-22

The first version, built for Atlassian Codegeist 2026.

### Added

- Reports from a photo, a voice note or one line of text, turned into a complete ticket.
- Severity for every ticket, and a work queue grouped by severity.
- Help from the nearest store that can give stock, equipment, staff or capacity, with safety holds on unsafe stock.
- Chain-wide incidents when several stores report the same problem, and alerts that head office sends.
- One Rovo agent with 24 actions, 8 of them also as MCP tools, with answers that fit each person's role.
- Head office page with a map of all 120 sample stores, a ticket panel and a Jira gadget.
- Hiring through Jira, with interviews in Google Calendar and Meet, and a first week plan in Confluence.
- Company guides in Confluence that the agent can use.
- Limits on every amount and note, and a way to cancel unclear reports.
- Tests for business rules, services, prompt injection and the manifest.
