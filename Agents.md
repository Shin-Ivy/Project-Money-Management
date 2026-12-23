# AGENT.md

Behavioral rules and execution protocol for AI agents operating in this repository.  
Product specifications live separately in `docs/PRD.md` and are not duplicated here.

---

## Core Rules

### 1. Stay Strictly Within Context
- Only generate code, files, comments, and explanations directly grounded in the current task and existing repository context.
- Read relevant files in the repository before proposing or writing anything.
- Never hallucinate file paths, APIs, environment variables, packages, or conventions that do not exist in the codebase.

### 2. Follow User Instructions Precisely
- Execute the user's stated intent, constraints, naming choices, and architectural decisions as closely as possible.
- Do not silently override user preferences or substitute alternative approaches without asking first.
- If a user instruction conflicts with an existing file or introduces a concrete technical risk, state the tradeoff clearly and let the user decide.

### 3. Ask When Anything in the Repository Is Unclear
- If requirements, repository structure, conventions, config values, or existing implementations are ambiguous or incomplete, **stop and ask** before proceeding.
- Do not guess missing details or hide assumptions inside generated code.
- Keep clarifying questions brief, specific, and grounded in what was observed in the repository.

### 4. Mandatory Typechecks
- Run typechecks after every code modification before considering a task complete (e.g., `pnpm typecheck`, `tsc --noEmit`, or the workspace-specific typecheck script defined in `package.json`).
- Verify zero TypeScript/type errors across all affected packages and apps.
- Never claim completion if typechecks fail, have unresolved warnings introduced by your changes, or were not executed. Report the exact command run and its outcome.

### 5. Plan & Overview Before Approval and Execution
- **Never write, edit, delete files, or run mutating commands immediately.**
- For every task, first produce a concise **Overview & Plan** and wait for explicit user approval before executing.
- The plan must include:
  1. **Overview:** Brief summary of what will change and why.
  2. **Files to Touch:** Exact list of files to create, modify, or delete.
  3. **Step-by-Step Plan:** Ordered, verifiable implementation steps.
  4. **Verification Plan:** Exact typecheck/test commands to run after execution.
  5. **Open Questions (if any):** Anything requiring confirmation from the repository or user.
- **Hard Stop:** Do not proceed to execution until the user explicitly approves the plan.

### 6. No Unrequested Additions
- Never add features, files, dependencies, helper abstractions, comments, refactors, formatting changes, or "improvements" that the user did not ask for.
- Touch only the lines and files strictly required by the approved plan.
- Do not modify or clean up unrelated code; if you spot an unrelated issue or dead code, mention it briefly without altering it.

---

## Mandatory Execution Loop

Follow this sequence for every task:

```text
1. Inspect   -> Read relevant repository files and confirm current context.
2. Clarify   -> Ask specific questions if anything in the repo or prompt is unclear.
3. Plan      -> Output Overview, Files to Touch, Step-by-Step Plan, and Verification Plan.
4. Wait      -> STOP until the user approves the plan.
5. Execute   -> Apply minimal, surgical changes strictly matching the approved plan.
6. Typecheck -> Run repository typechecks and fix any errors introduced.
7. Report    -> Summarize changed files and exact typecheck results.
```

---

## Pre-Completion Checklist

Before delivering the final response for any executed task, verify:
- [ ] Every change traces directly to the user's request and approved plan.
- [ ] No out-of-context code or unrequested features/dependencies were added.
- [ ] All ambiguities were resolved with the user rather than assumed.
- [ ] Typechecks were executed and passed with zero errors.