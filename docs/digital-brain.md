# Digital Brain — the enterprise brain (Anvaya's intelligence layer)

> **Status: canonical reference. MANDATORY — store, follow, and implement this way
> only.** This is the companion to [`docs/digital-dna.md`](digital-dna.md). Together
> they are the non-negotiable model for how Anvaya is built and run. Intelligence
> features MUST follow this structure; no ad-hoc AI flows.

**Digital DNA defines who we are. Digital Brain determines what we should do.**
The Brain is the reasoning/decision layer over the family graph (the DNA). Applied to
Anvaya: it turns a family's identity, knowledge, relationships and governance into the
right decision or action, at the right time, for the right outcome.

## Human brain → Digital Brain mapping

| Human brain | Digital Brain | Anvaya mapping |
|-------------|---------------|----------------|
| Receives signals | Consumes enterprise signals | Connector ingest, document uploads, events from the cells |
| Understands context | Uses context from **Digital DNA** | Reads the family graph + catalog (identity, knowledge, relationships, governance) |
| Learns | Learns from data & outcomes | Feedback from user actions/corrections (e.g. extraction review) |
| Reasons | Uses AI Fabric & DSLMs | Reasoning over the per-cell graph + catalog metadata |
| Predicts | Generates insights & forecasts | Expiry/renewal forecasts, completeness scoring, "what we found" |
| Makes decisions | Recommends next best actions | Suggested tasks/reminders, share recommendations |
| Coordinates actions | Orchestrates agents & workflows | Workflow/task engine, sharing/disclosure, legacy transfer |
| Continuously improves | Drives optimization & learning | Model/heuristic improvement from outcomes |

## How the Brain thinks & acts — the 6-step cycle (MUST follow)

Every intelligence feature is implemented as this closed loop, never as a one-off call:

```
1. CONTEXT FROM DIGITAL DNA   →  2. RECEIVE SIGNALS & OBSERVE  →  3. UNDERSTAND & REASON
        ↑                                                                    ↓
6. LEARN & IMPROVE            ←  5. COORDINATE & ACT           ←  4. PREDICT & RECOMMEND
```

1. **Context from Digital DNA** — load identity, knowledge, relationships, governance,
   policies/rules from the family graph + catalog. Context is the starting point, always.
2. **Receive signals & observe** — Vision/OCR, applications, connectors, external
   sources; tied to the Senses/Observability DNA layer.
3. **Understand & reason** — AI fabric, DSLMs, analytics, models over the context.
4. **Predict & recommend** — insights, forecasts, next-best-actions.
5. **Coordinate & act** — agents, workflows, automation, enterprise/family systems —
   **only within governance** (RBAC, residency, audit; approvals where required).
6. **Learn & improve** — outcomes, feedback, continuous learning, model improvement →
   feeds back into context.

**Purpose: deliver the right decision or action at the right time for the right outcome.**

## What powers the Digital Brain

```
Digital DNA  +  Enterprise Awareness  +  Data & Platform  +  AI Fabric & DSLMs  +  Agents & Workflows
(identity,      (real-time signals:      (high-quality,       (models, tools,        (agentic AI,
 knowledge,      Vision/Speech AI,        accessible data:     guardrails, LLMs,      automation,
 relationships,  IoT, observability,      data/integration     ML/AI governance)      APIs, family apps)
 governance)     applications)            fabric, cloud/edge)
                                          = DIGITAL BRAIN — family intelligence at scale
```

## What the Digital Brain delivers

Smarter decisions · predict & prevent · automate & orchestrate · continuous learning ·
**trusted & responsible AI** (explainability, safety, compliance) · scale intelligence
(reusable across functions, products, regions/jurisdictions).

## Digital Brain maturity ladder (the build sequence)

| Level | Stage | Question | Anvaya status |
|-------|-------|----------|---------------|
| 1 | **Reporting** | What happened? | MVP scope |
| 2 | **Insights** | Why did it happen? | MVP scope ("magic moment") |
| 3 | **Prediction** | What will happen? | Next (expiry/renewal forecasts) |
| 4 | **Recommendation** | What should we do? | Next (next-best-action) |
| 5 | **Automation** | Execute approved actions | Later (gated by approval) |
| 6 | **Autonomous** | Act, learn, optimize continuously | Later |

**MVP sits at levels 1–2.** Higher levels are added up the ladder — never skipped.

## How to follow this (engineering rules — MANDATORY)

1. **DNA before Brain** — the Brain always starts from Digital DNA context (step 1).
   No intelligence feature reads raw rows; it reads the governed graph + catalog.
2. **Closed loop only** — implement the full 6-step cycle (context → observe → reason
   → predict/recommend → act → learn), even if a step is minimal at first. No
   fire-and-forget AI calls.
3. **Governed action (step 5)** — any action the Brain takes goes through the same
   governance as a human: RBAC, residency routing to the correct country cell,
   tamper-evident audit, and **explicit approval before anything irreversible**.
   Automation (L5) executes only *approved* actions.
4. **Responsible AI** — explainability (show provenance/confidence), safety,
   compliance per jurisdiction; never expose PII/secrets in prompts, logs or traces.
5. **Climb the ladder** — build level N before N+1; MVP = Reporting + Insights.
6. **Observable** — every Brain cycle emits traces/metrics/structured logs with
   correlation IDs (Senses/Observability DNA layer).

Together with [`docs/digital-dna.md`](digital-dna.md), this is the canonical model.
**Build this way only.**
