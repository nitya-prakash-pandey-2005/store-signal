# Store Signal

Store Signal connects the locations of a food store chain through Jira Service Management and Rovo. A store describes a problem in plain words. The app then finds help at a nearby store, or spots that several stores have the same problem and warns the whole chain.

Built with Atlassian Forge for Codegeist 2026.

## What it does

| Operation | How it works |
| --- | --- |
| Store directory | Head office adds stores and assigns managers |
| Stock sharing | Asks the nearest store that can cover the request, or splits it between stores |
| Equipment sharing | Lends fryers, printers and grills, and tracks the return |
| Staff sharing | Lends cooks, cashiers and helpers, and tracks the return |
| Transfers | Tracks each request until the receiving store confirms |
| Common problems | Joins similar tickets into one chain-wide incident |
| Alerts | Head office approves a message and every store confirms it |
| Moving orders | Finds a store with spare order capacity |
| Approval and escalation | Asks the next store after a decline, or after 5 to 15 minutes of silence |
| Hiring | Plans interviews without double booking and checks safety training before the first shift |
| Head office view | Map, requests, incidents, stock and costs on one page |

**Unsafe stock is never shared.** One food safety report holds the reported batch at every store. Open transfers that use it are moved to a safe store.

![Home page with every operation, a store map and the latest activity](docs/images/dashboard.png)

## A photo, a voice note or one line is enough

A store sends it to the service project, by email or through the portal, in any language. The app then:

1. Reads the photo, turns the voice note into text and understands the message
2. Fills in the store, problem, item, batch and severity on the ticket
3. Adds the next steps, and the nearest stores with safe stock, as an internal note
4. Checks whether other stores reported the same problem

If something is missing, the app asks in a comment. The store just replies.

## Severity

The app sets the level itself, so every store is treated the same way.

| Level | Solve within | Examples |
| --- | --- | --- |
| Critical | 1 hour | Unsafe food, payment or billing down, a store that cannot serve |
| High | 4 hours | An item has run out, broken equipment, online orders down |
| Medium | 12 hours | Stock below the minimum, late supply, customer service |
| Low | 3 days | Building work and licences, stock still above the minimum |

A problem moves up one level when it spreads to several stores, or when no single store can cover a request. The Jira ticket gets the matching priority.

## Where to find it in Jira

- **Rovo agent:** chat with Store Signal to report, reply and check status
- **Apps menu:** the head office page
- **Dashboard gadget:** open incidents and requests
- **Ticket panel:** accept, decline, send and receive from the ticket

## Set up

You need Node.js 22, the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/) and a Jira site with a service project.

```sh
npm install
npm --prefix static/dashboard install
npm --prefix static/dashboard run build
forge register
forge deploy
forge install
```

To read photos, voice notes and unclear messages, add an OpenAI API key. It is stored encrypted by Forge. Without a key, the app still understands simple messages like "Lincoln Park needs 5 lb beef".

```sh
forge variables set --encrypt OPENAI_API_KEY
forge deploy
```

You can choose other models with `forge variables set OPENAI_MODEL <model>` and `OPENAI_SPEECH_MODEL`.

Open **Apps > Store Signal** as a Jira admin, then choose a project and a work type. You can load the sample network: 120 outlets of Brightfork Burgers, an invented chain around Chicago, or add your own stores under **Settings**.

## Develop

```sh
npm test                               # run all tests
npm --prefix static/dashboard run dev  # preview the dashboard without Jira
```

The local preview runs the real services on in-memory sample data.

## Hiring

![Hiring board from new candidate to ready to work](docs/images/hiring.png)

## Privacy

When a ticket has a photo, a voice note or an unclear message, the app sends its text, up to three photos and up to three voice notes to OpenAI. It asks OpenAI not to store the answer. Other tickets stay inside Atlassian.

Candidate details are never sent to OpenAI by this app, and only the store's manager and head office see them on the Hiring page. People who can open the Jira project can also see the hiring tickets. AI never scores or chooses candidates.

## Limits

- Brightfork Burgers is an invented chain. Its stores, stock, unit costs and coordinates are made up for the demo.
- Stock levels come from manual counts. No POS is connected yet.
- Moving orders reserves capacity and tracks the work. It does not change orders in delivery apps.
- Distances are straight lines, not driving routes.

See [docs/architecture.md](docs/architecture.md) for the design.
