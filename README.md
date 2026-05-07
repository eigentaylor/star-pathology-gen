# STAR Pathology Generator

This repository contains a static dark-mode GitHub Pages prototype for finding small STAR-voting pathologies with three candidates: A, B, and C.

## Current scope

- Searches for minimal profiles using sincere STAR ballots only.
- Supports two pathology types:
  - none (constraints only)
  - participation failure
  - strategic incentive
- Supports three strategic-deviation modes:
  - preserve ranking
  - any deviation
  - any deviation with top = 5 and bottom = 0
- Lets users set pairwise-majority relations and aggregate score-order requirements as either hard constraints or post-filters.
- Requires an unambiguous runoff cutoff: the second and third score totals cannot tie.
- Optimizes for fewest distinct ballot types first, then fewest total voters.

## Ballot model

For sincere ballots, every voter:

- gives their favorite candidate 5 stars
- gives their least favorite candidate 0 stars
- gives their middle-ranked candidate an integer score from 1 to 4

For strategic ballots, the allowed manipulation space depends on the selected strategic mode.

## Search model

The current solver is an exact enumeration over sincere ballot types with automatic progressive horizons. The UI does not ask users for voter/ballot-type caps. Search always prioritizes fewer distinct ballot types before fewer voters and expands the horizon automatically.

An internal safety horizon still exists to avoid unbounded browser lockups on impossible or very restrictive constraints.

## Local use

Open [index.html](./index.html) in a browser to use the app directly.

Run tests with:

```bash
npm test
```

## Files

- `index.html`: static app shell
- `styles.css`: dark-mode styling
- `app.js`: UI state and rendering
- `star.js`: STAR tally and runoff logic
- `pathologies.js`: participation and strategic predicates
- `constraints.js`: pairwise and score-order checks
- `solver.js`: bounded minimal-profile search
