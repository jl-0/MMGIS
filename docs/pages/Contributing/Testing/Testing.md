---
layout: page
title: Testing & Capability Traceability
permalink: /contributing/testing
parent: Contributing
nav_order: 5
---

# Testing & Capability Traceability

##### Contents

- [Overview](#overview)
- [The capability registry](#the-capability-registry)
- [Test levels](#test-levels)
- [Writing a test](#writing-a-test)
- [Known failures, regressions and scenarios](#known-failures-regressions-and-scenarios)
- [The test report](#the-test-report)
- [Continuous integration](#continuous-integration)
- [Code coverage](#code-coverage)
- [Checklist for a pull request](#checklist-for-a-pull-request)

---

## Overview

Every MMGIS Playwright test belongs to a **capability**: something MMGIS does for its
users, such as "Layer filtering" or "Login providers (proxy, LDAP)". Capabilities are
listed in [`tests/capabilities/capabilities.yml`](https://github.com/NASA-AMMOS/MMGIS/blob/development/tests/capabilities/capabilities.yml).
After every run, the capability report shows, per capability:

- which tests ran, in which configurations, and their results;
- which **test levels** (unit, API, browser flow) it has, and which required levels have no tests;
- the planned behaviours (scenarios) that a test automates, and those not yet automated;
- tests added or changed since the last release, from git history;
- line coverage of the code the capability owns, when coverage is collected.

How to run the suites, the test database and the AUTH modes are described in
[`tests/README.md`](https://github.com/NASA-AMMOS/MMGIS/blob/development/tests/README.md).

## The capability registry

The registry has two levels: a top-level capability (`layers`) and its children
(`layers.filtering`). Tests belong to a child.

```yaml
- id: layers
  name: Layers & Layer Types
  risk: high # children inherit it
  children:
    - id: layers.filtering
      name: Layer filtering
      requires: [unit, flow] # test levels it must have
      description: Filtering layer features by property and spatial extent.
      code: # product code it owns (coverage, PR checks)
        - src/essence/Basics/Layers_/Filtering/**
      tests: # spec files that test it
        - tests/e2e/map/layer-filtering.spec.js
      scenarios: # behaviours that should be covered
        - { id: LAYERS-FILTERING-01, title: Layer filtering functionality }
        - { id: LAYERS-FILTERING-02, title: Clearing a filter restores all features }
```

A test's capability is, in order:

1. an explicit tag on the test or its `describe`: `{ tag: '@cap:layers.vector' }`. Use it when
   one spec file covers several capabilities;
2. otherwise the spec file matched against the `tests:` globs. An exact path beats a glob;
   between globs, the first in the file wins.

| Field         | Meaning                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------- |
| `status`      | `active` (default), `planned` or `excluded` (needs `reason`)                                  |
| `risk`        | `high`, `medium` or `low`: how bad a regression would be. Gaps are listed highest risk first. |
| `requires`    | Test levels the capability must have. Required on every active child.                         |
| `code`        | Globs of product code the capability owns                                                     |
| `tests`       | Globs of the spec files that test it                                                          |
| `specs`       | Related spec-kit folders in `specs/`                                                          |
| `scenarios`   | `{ id, title }` behaviours; the id is the capability id upper-cased plus a number             |

`npm run test:registry` checks the registry against the repository. It runs in CI with
the unit tests and fails when:

- a spec file belongs to no capability, or a `tests:`, `code:` or `levels:` glob matches nothing;
- a `@cap:` tag or a `scenario()` id names something that does not exist;
- an entry is malformed (ids, status, risk, levels, scenario ids, missing `requires`);
- a spec imports `test` from `@playwright/test` instead of `tests/helpers/test.js`.

The message says what to add or fix.

## Test levels

| Level  | What it tests                                                                   | Runs against        |
| ------ | ------------------------------------------------------------------------------- | ------------------- |
| `unit` | Functions, modules and static checks                                            | No server           |
| `api`  | HTTP routes, backend plugins, security and startup behaviour                    | A running test server |
| `flow` | User flows in the browser, including corner cases                               | The built app       |

A test's level is its `@unit`, `@api` or `@flow` tag, otherwise the first `levels:` glob
in the registry that matches its spec file (for example `tests/unit/**` is unit and
`plugins/core/backend/**` is api). Anything else is a flow test.

Each capability lists the levels it needs in `requires:`. The report flags a **gap** when
a required level ran in that report but the capability has no tests at that level. A
required level that did not run at all is shown as "not run", not as a gap. When a level
genuinely does not apply, change `requires:` rather than adding a token test.

## Writing a test

Import `test` and `expect` from the MMGIS test entry point, not from `@playwright/test`:

```javascript
import { test, expect, scenario, about } from '../../helpers/test.js';

test.describe('Layer Filtering', () => {
  test('clear filter restores all features', async ({ page }) => {
    scenario('LAYERS-FILTERING-02');
    about('Clearing the filter on "Initial Filters" shows every feature again.');
    // ...
  });
});
```

It re-exports everything from `@playwright/test`, collects browser coverage when it is
switched on, and provides the traceability helpers below.

Then:

1. put the spec file under a capability's `tests:` globs (or tag the test `@cap:<id>`);
2. if the test is a unit test outside `tests/unit/` and not named `*-unit.spec.js`, tag it `@unit`;
3. run `npm run test:registry`.

Playwright reads any `@word` in a test title as a tag, so keep `@` out of titles.

## Known failures, regressions and scenarios

| Helper                       | Use it when                                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `knownFailure(ticket, why)`  | A product bug, tracked by a ticket, makes the test fail. The run stays green while it fails and turns red ("passed unexpectedly") once the bug is fixed: then delete the call and keep the test as a regression test. Never without a ticket. |
| `needsReview(id, why)`       | A failure has been seen but not triaged yet. The test still fails; the note tells reviewers what is known.        |
| `issue(ticket, what)`        | The test guards against a fixed bug. Links it to the ticket or PR.                                                 |
| `scenario(...ids)`           | The test automates planned behaviours from the registry.                                                           |
| `about(text)`                | A plain-language statement of what the test checks, shown in the report's test procedures.                         |

## The test report

Locally, every run writes `test-report/` next to the Playwright HTML report:

| File                     | Contents                                                                     |
| ------------------------ | ---------------------------------------------------------------------------- |
| `index.html`             | The full capability report                                                   |
| `overview.md`            | Short summary, used as the CI job summary                                    |
| `summary.json`           | Counts, level gaps and coverage per capability                               |
| `traceability.json`      | Capability → tests → code, for reviewers and automated PR review             |
| `pdf/mmgis-test-report.pdf` | `npm run report:pdf`: the report with every section expanded              |

`npm run report:render` re-renders the report from `test-report/data.json`, for example
after collecting coverage. `npm run report:pr` (`--base origin/development`) writes
`pr-traceability.md`: the tests a branch adds or changes per capability, and product code
it changes in a capability without changing any of its tests.

"New" and "modified" compare each test with the last release tag (`git blame`), so they
need full git history. Set `MMGIS_BASELINE_RELEASE=<tag>` to compare with another release.

## Continuous integration

`.github/workflows/playwright-tests.yml`:

| Job         | Runs                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| `test`      | Unit, registry and CI checks, plugin unit tests, API/security/startup, backend plugins and auth flows, under `SITE_ACCESS=public` and `required` |
| `plugin-ci` | Plugins that need an outside service (LDAP, the proxy login provider), one job per variant            |
| `flow`      | Browser flows against the built app and Configure page. Not yet a required check (see below).        |
| `report`    | Merges every job's results into one report                                                            |

Each Playwright run writes a blob report named by `MMGIS_RUN_TAG` (for example
`api-required`). The `report` job merges them, so a test run under several configurations
is one test with several results. The merged report is the `test-report` artifact (HTML
report, capability report, and the PDF at `test-report/pdf/mmgis-test-report.pdf`); it is the
only artifact a passing run keeps. The `blob-report-*` artifacts are deleted once merged, and
`test-results-*` (traces and screenshots) is uploaded only when a test step fails. Its summary, and on pull requests the PR traceability
check, appear on the run's summary page.

The `flow` job uses `continue-on-error` until its existing failures are fixed or marked
`knownFailure`. Its results still appear in the report. A manual run
(`workflow_dispatch`) can skip it with `run_flows: false`.

## Code coverage

```bash
npm run test:coverage
```

This runs the suite with V8 coverage of the unit-test workers and the test server, and
Chromium JS coverage mapped back to `src/` and `plugins/` through source maps. It writes
`coverage/` (`lcov.info` for SonarQube and editors, `index.html` to browse) and re-renders
the capability report with coverage per capability. CI does not collect coverage yet.

## Checklist for a pull request

- New or changed tests are mapped to a capability, and `npm run test:registry` passes.
- User-visible behaviour has a `flow` test. New behaviour has a scenario in the registry and a test that claims it.
- The report shows no new gaps in the capabilities you changed (see the PR traceability section of the run summary).
- A failing test you did not fix is a `knownFailure` with a ticket, not a skip.
