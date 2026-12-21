# Architecture

```mermaid
flowchart TB
  subgraph People["👥 People"]
    direction LR
    P1["🧑‍🍳 Store team<br/><small>Photo, voice note or message</small>"]
    P2["🧑‍💼 Store manager<br/><small>Chat in any language</small>"]
    P3["🏢 Head office<br/><small>Approves alerts, manages stores</small>"]
    P1 ~~~ P2 ~~~ P3
  end

  subgraph Atlassian["☁️ Atlassian Cloud"]
    direction LR
    T["🎫 Service project ticket<br/><small>Portal, email or Jira</small>"]
    R["🤖 Rovo agent<br/><small>24 actions, 8 as MCP tools</small>"]
    UI["📊 Jira pages<br/><small>Head office page,<br/>gadget, ticket panel</small>"]
    T ~~~ R ~~~ UI
  end

  subgraph App["⚙️ Store Signal · Forge app on Node.js 22"]
    direction TB
    subgraph H["Handlers · src/handlers"]
      direction LR
      H1["Event triggers<br/><small>New tickets and replies</small>"]
      H2["Action handlers<br/><small>Rovo and MCP calls</small>"]
      H3["UI resolver<br/><small>Calls from the pages</small>"]
      H4["⏱️ Scheduled check<br/><small>Every 5 minutes</small>"]
      H1 ~~~ H2 ~~~ H3 ~~~ H4
    end
    subgraph S["Services · src/services · one complete flow each"]
      direction LR
      S1[Intake] ~~~ S2[Assistant] ~~~ S3[Transfers] ~~~ S4[Incidents] ~~~ S5[Directory] ~~~ S6[Hiring] ~~~ S7[Planning]
    end
    D["📐 Domain rules<br/>src/domain<br/><small>Severity, matching, safety holds,<br/>incidents, transfer states, permissions<br/>Plain JavaScript, no Forge code</small>"]
    subgraph A["Adapters · src/adapters"]
      direction LR
      A1["🗄️ Repository<br/><small>Version check on every write</small>"]
      A2["🔗 Atlassian client<br/><small>Tickets, notes, guides, reports</small>"]
      A3["🌐 Google client<br/><small>AI answers checked again</small>"]
      A1 ~~~ A2 ~~~ A3
    end
  end

  subgraph Data["Data and outside services"]
    direction LR
  KVS[("💾 Forge storage<br/><small>Stores, stock, requests,<br/>incidents, hiring</small>")]
    JC["📘 Jira and Confluence<br/><small>Tickets for work,<br/>pages for knowledge</small>"]
    G["✨ Google services<br/><small>Only when set up<br/>Gemini reads photos and voice<br/>Calendar and Meet for interviews</small>"]
    KVS ~~~ JC ~~~ G
  end

  People --> Atlassian
  Atlassian --> H
  H --> S
  S --> D
  S --> A
  A --> Data

  classDef people fill:#fff4e5,stroke:#f59e0b,color:#78350f
  classDef atl fill:#e8f0fe,stroke:#0c66e4,color:#09326c
  classDef handler fill:#f3e8ff,stroke:#8b5cf6,color:#3b0764
  classDef service fill:#dcfce7,stroke:#16a34a,color:#14532d
  classDef domain fill:#fef9c3,stroke:#ca8a04,color:#713f12,stroke-width:2px
  classDef adapter fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
  classDef store fill:#f1f5f9,stroke:#475569,color:#0f172a
  classDef ext fill:#fdf2f8,stroke:#db2777,color:#831843,stroke-dasharray:5 4
  class P1,P2,P3 people
  class T,R,UI,JC atl
  class H1,H2,H3,H4 handler
  class S1,S2,S3,S4,S5,S6,S7 service
  class D domain
  class A1,A2,A3 adapter
  class KVS store
  class G ext
  style App fill:#fafafa,stroke:#334155,stroke-width:2px
  style H fill:#faf5ff,stroke:#8b5cf6
  style S fill:#f0fdf4,stroke:#16a34a
  style A fill:#f0f9ff,stroke:#0284c7
  style Data fill:none,stroke:#475569,stroke-dasharray:3 3
  style People fill:none,stroke:#f59e0b,stroke-dasharray:3 3
  style Atlassian fill:none,stroke:#0c66e4,stroke-dasharray:3 3
```

This diagram is written in Mermaid, so GitHub draws it from the text. To change it, edit the text above.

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
