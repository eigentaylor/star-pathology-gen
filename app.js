import { createEmptyConstraintBundle } from "./constraints.js";
import { STRATEGIC_MODES } from "./pathologies.js";
import { PATHOLOGY_TYPES, solveMinimalProfile } from "./solver.js";
import { CANDIDATES } from "./star.js";

const state = {
    searchResult: null,
    activeIndex: 0,
};

const form = document.querySelector("#search-form");
const status = document.querySelector("#search-status");
const resultsPanel = document.querySelector("#results-panel");
const nextButton = document.querySelector("#next-result");

hydrateFormFromUrl();
syncModeVisibility();
renderEmptyState();

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    syncUrl();
    setStatus("Searching bounded profile space...", "pending");
    nextButton.disabled = true;
    await nextFrame();

    const searchOptions = readSearchOptions();
    const searchResult = solveMinimalProfile(searchOptions);
    state.searchResult = searchResult;
    state.activeIndex = 0;

    if (searchResult.results.length === 0) {
        const suffix = searchResult.exhaustedAutoHorizon
            ? " No witness was found inside the current automatic horizon."
            : "";
        setStatus(
            `No matching profile found after checking ${searchResult.checkedProfiles.toLocaleString()} profiles.${suffix}`,
            "empty"
        );
        renderEmptyState();
        return;
    }

    const minimality = `${searchResult.minimality.distinctBallotTypes} ballot type(s), ${searchResult.minimality.totalVoters} voter(s)`;
    const truncation = searchResult.truncated ? " Showing the first page of minimal results." : "";
    const horizonNote = searchResult.exhaustedAutoHorizon
        ? " Automatic horizon exhausted."
        : "";
    setStatus(
        `Found ${searchResult.results.length} minimal result(s) at ${minimality} after checking ${searchResult.checkedProfiles.toLocaleString()} profiles.${truncation}${horizonNote}`,
        "success"
    );
    nextButton.disabled = searchResult.results.length <= 1;
    renderActiveResult();
});

nextButton.addEventListener("click", () => {
    if (!state.searchResult || state.searchResult.results.length === 0) {
        return;
    }

    state.activeIndex = (state.activeIndex + 1) % state.searchResult.results.length;
    renderActiveResult();
});

form.querySelector("#pathology-type").addEventListener("change", syncModeVisibility);

function readSearchOptions() {
    const formData = new FormData(form);
    const constraints = createEmptyConstraintBundle();

    constraints.pairwise = constraints.pairwise.map((constraint) => ({
        ...constraint,
        relation: formData.get(`pair-${constraint.left}${constraint.right}-relation`),
        mode: formData.get(`pair-${constraint.left}${constraint.right}-mode`),
    }));

    constraints.scoreOrder = {
        order: formData.get("score-order"),
        mode: formData.get("score-order-mode"),
    };

    return {
        pathologyType: formData.get("pathology-type"),
        strategicMode: formData.get("strategic-mode"),
        constraints,
    };
}

function renderActiveResult() {
    const result = state.searchResult.results[state.activeIndex];
    const position = state.activeIndex + 1;
    const constraintMarkup = renderConstraintSummary(result.constraintCheck.details);
    const pathologyMarkup = renderPathology(result.pathology);

    resultsPanel.innerHTML = `
    <div class="result-header">
      <div>
        <p class="eyebrow">Minimal result ${position} / ${state.searchResult.results.length}</p>
        <h3>${getPathologyLabel(result.pathology.pathologyType)}</h3>
      </div>
      <div class="pill-row">
        <span class="pill">${state.searchResult.minimality.distinctBallotTypes} ballot type(s)</span>
        <span class="pill">${state.searchResult.minimality.totalVoters} voter(s)</span>
      </div>
    </div>
    <div class="grid two-up">
      <section class="panel inset">
        <p class="section-label">Sincere profile</p>
        ${renderProfile(result.profile)}
      </section>
      <section class="panel inset">
        <p class="section-label">Election summary</p>
        ${renderElectionSummary(result.pathology.baseline, result.profile)}
      </section>
    </div>
    <section class="panel inset accent-panel">
      <p class="section-label">Pathology explanation</p>
      ${pathologyMarkup}
    </section>
    <div class="grid two-up">
      <section class="panel inset">
        <p class="section-label">Constraint checks</p>
        ${constraintMarkup}
      </section>
      <section class="panel inset">
        <p class="section-label">Improved outcome</p>
        ${renderElectionSummary(result.pathology.improvedOutcome, getImprovedProfile(result.pathology, result.profile))}
      </section>
    </div>
  `;
}

function renderProfile(profile) {
    return `
    <div class="profile-list">
      ${profile
            .map(
                (entry) => `
            <article class="ballot-card">
              <div class="ballot-count">${entry.count} voter(s)</div>
              <div class="ballot-ranking">${entry.ranking.join(" > ")}</div>
              <div class="score-row">${Object.entries(entry.scores)
                        .map(([candidate, score]) => `<span>${candidate}: ${score}</span>`)
                        .join("")}</div>
            </article>
          `
            )
            .join("")}
    </div>
  `;
}

function renderElectionSummary(outcome, profile) {
  const matrixMarkup = renderStarMatrix(profile, outcome.scoreTotals);

    return `
    <dl class="summary-list">
      <div><dt>Score totals</dt><dd>${Object.entries(outcome.scoreTotals)
            .map(([candidate, score]) => `${candidate} ${score}`)
            .join(" · ")}</dd></div>
      <div><dt>Finalists</dt><dd>${outcome.finalists.join(" vs ")}</dd></div>
      <div><dt>Runoff</dt><dd>${outcome.finalists[0]} ${outcome.runoff[outcome.finalists[0]]} · ${outcome.finalists[1]} ${outcome.runoff[outcome.finalists[1]]} · ties ${outcome.runoff.tieBallots}</dd></div>
      <div><dt>Winner</dt><dd>${outcome.winner}</dd></div>
    </dl>
    <div class="matrix-wrap">
      <p class="matrix-title">STAR matrix</p>
      ${matrixMarkup}
    </div>
  `;
}

function renderStarMatrix(profile, scoreTotals) {
  const totalVoters = profile.reduce((sum, entry) => sum + entry.count, 0);

  const rows = CANDIDATES
    .map((rowCandidate) => {
      const cells = CANDIDATES
        .map((columnCandidate) => {
          if (rowCandidate === columnCandidate) {
            return `
              <td class="matrix-cell diagonal">
                <span class="matrix-label">${rowCandidate} score</span>
                <strong>${scoreTotals[rowCandidate]}</strong>
              </td>
            `;
          }

          const preferredCount = profile.reduce((sum, entry) => {
            return sum + (entry.scores[rowCandidate] > entry.scores[columnCandidate] ? entry.count : 0);
          }, 0);
          const pct = totalVoters > 0 ? (preferredCount / totalVoters) * 100 : 0;

          return `
            <td class="matrix-cell off-diagonal">
              <span class="matrix-label">${rowCandidate}>${columnCandidate}</span>
              <strong>${formatPct(pct)}</strong>
            </td>
          `;
        })
        .join("");

      return `
        <tr>
          <th scope="row">${rowCandidate}</th>
          ${cells}
        </tr>
      `;
    })
    .join("");

  return `
    <table class="star-matrix">
      <thead>
        <tr>
          <th></th>
          ${CANDIDATES.map((candidate) => `<th scope="col">${candidate}</th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  `;
}

function getImprovedProfile(pathology, baselineProfile) {
  if (pathology.pathologyType === PATHOLOGY_TYPES.PARTICIPATION) {
    return pathology.reducedProfile;
  }

  if (pathology.pathologyType === PATHOLOGY_TYPES.STRATEGIC) {
    return pathology.manipulatedProfile;
  }

  return baselineProfile;
}

function formatPct(value) {
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

function renderPathology(pathology) {
    if (pathology.pathologyType === PATHOLOGY_TYPES.NONE) {
        return '<p class="body-copy">No pathology was requested. This profile is a minimal witness for the selected constraints and has an unambiguous runoff cutoff.</p>';
    }

    if (pathology.pathologyType === PATHOLOGY_TYPES.PARTICIPATION) {
        return `
      <p class="body-copy">A voter with true ranking <strong>${pathology.voter.ranking.join(" > ")}</strong> gets a better winner by abstaining. Their sincere ballot is ${renderScoresInline(pathology.voter.sincereScores)}. The original winner is <strong>${pathology.baseline.winner}</strong>; after removing one such voter, the winner becomes <strong>${pathology.improvedOutcome.winner}</strong>.</p>
      <p class="body-copy subtle">Profile after removal:</p>
      ${renderProfile(pathology.reducedProfile)}
    `;
    }

    return `
    <p class="body-copy">A voter with true ranking <strong>${pathology.voter.ranking.join(" > ")}</strong> can improve the winner by changing their ballot. Sincere ballot: ${renderScoresInline(pathology.voter.sincereScores)}. Strategic ballot: ${renderScoresInline(pathology.voter.strategicScores)}. The winner changes from <strong>${pathology.baseline.winner}</strong> to <strong>${pathology.improvedOutcome.winner}</strong>.</p>
    <p class="body-copy subtle">Manipulated profile:</p>
    ${renderProfile(pathology.manipulatedProfile)}
  `;
}

function renderConstraintSummary(details) {
    if (details.length === 0) {
        return '<p class="body-copy">No additional hard constraints or post-filters were active.</p>';
    }

    return `
    <ul class="constraint-list">
      ${details
            .map(
                (detail) => `
            <li class="${detail.matched ? "matched" : "unmatched"}">
              <span>${detail.kind === "pairwise" ? detail.key : "score order"}</span>
              <span>${detail.mode}</span>
              <span>${detail.expected}</span>
              <span>${detail.actual}</span>
            </li>
          `
            )
            .join("")}
    </ul>
  `;
}

function renderScoresInline(scores) {
    return Object.entries(scores)
        .map(([candidate, score]) => `${candidate}:${score}`)
        .join(" ");
}

function renderEmptyState() {
    resultsPanel.innerHTML = `
    <div class="empty-state">
      <p class="eyebrow">Ready</p>
      <h3>No search result yet</h3>
      <p class="body-copy">Use the controls to search for a minimal 3-candidate STAR profile. Search prioritizes ballot types first, then voters, and expands its horizon automatically.</p>
    </div>
  `;
}

function setStatus(message, tone) {
    status.textContent = message;
    status.dataset.tone = tone;
}

function syncModeVisibility() {
    const pathologyType = form.querySelector("#pathology-type").value;
    const strategicGroup = document.querySelector("#strategic-mode-group");
    strategicGroup.hidden = pathologyType !== PATHOLOGY_TYPES.STRATEGIC;
}

function getPathologyLabel(pathologyType) {
    if (pathologyType === PATHOLOGY_TYPES.NONE) {
        return "No pathology";
    }

    if (pathologyType === PATHOLOGY_TYPES.PARTICIPATION) {
        return "Participation failure";
    }

    return "Strategic incentive";
}

function syncUrl() {
    const formData = new FormData(form);
    const params = new URLSearchParams();

    for (const [key, value] of formData.entries()) {
        params.set(key, value);
    }

    window.history.replaceState({}, "", `${window.location.pathname}?${params.toString()}`);
}

function hydrateFormFromUrl() {
    const params = new URLSearchParams(window.location.search);

    for (const [key, value] of params.entries()) {
        const field = form.elements.namedItem(key);
        if (!field) {
            continue;
        }

        field.value = value;
    }
}

function nextFrame() {
    return new Promise((resolve) => {
        requestAnimationFrame(() => resolve());
    });
}