# Architecture

![Store Signal architecture](images/architecture.png)

The editable source of this image is [architecture.svg](images/architecture.svg).

## Layers

| Folder | Job |
| --- | --- |
| `src/domain` | Rules with no Forge code, such as matching and safety holds |
| `src/services` | Complete flows that use the rules, storage and Jira |
| `src/adapters` | Forge storage, the Jira REST API and Gemini |
| `src/handlers` | Entry points for Rovo, triggers, the timer and the pages |
| `static/dashboard` | The head office page |

## Decisions

**Rovo understands, code decides.** The agent turns chat into fields. Code picks the store and the quantity, so results are repeatable and tested.

**People approve.** A store must accept before its stock is reserved. Head office must approve an alert before it is sent.

**Identity comes from Forge.** Permissions use the account ID in the Forge context, never a name from chat.

**Two people can act at once.** Documents have a version number. A write fails and retries if someone else changed the document, so the same stock cannot be promised twice.

**AI reads, code checks.** Gemini reads photos, voice notes and unclear messages, and must answer in a fixed format. The app checks every value again and drops anything unknown. Text in a photo or message cannot trigger an action. Clear messages use a small parser and no AI.

**Slow work waits in a queue.** A Jira event must finish quickly. It only adds the ticket to a queue, and a consumer with a longer time limit reads the photo or voice note.

**Written details win.** If the text and the photo disagree, the app uses what the person wrote.

**Severity follows facts.** It comes from the type of problem and the stock that is left. People can only say that a store cannot serve customers, which makes the work critical.

## When tickets become an incident

Reports match when the problem type, item and batch are the same and they arrive within two hours. Food safety needs two different stores. Other problems need three.

## Transfer lifecycle

```mermaid
stateDiagram-v2
  [*] --> Open
  Open --> Waiting: store found
  Open --> Escalated: no store can help
  Waiting --> Waiting: declined or no reply
  Waiting --> Approved: store accepts
  Waiting --> Escalated: no store left
  Escalated --> Waiting: head office picks a store
  Approved --> Waiting: stock put on hold
  Approved --> Sent
  Sent --> Received
  Received --> [*]: stock
  Received --> Returned: equipment, staff, capacity
  Returned --> [*]
```

A request can be cancelled at any point before it is sent.

**Guides and rules share one source.** The Confluence guides are built from the same steps and severity levels that the app uses. People can edit the pages later, and the app never overwrites them.

**One agent, one set of rules.** People should not have to choose between agents, so one Rovo agent has every action. Its instructions group the actions by job. The actions call the same services as the pages, so permissions are checked in one place.
