const page = document.querySelector<HTMLElement>(".overview")!;
const tabs = page.querySelector<HTMLElement>(".tabs")!;
const panels = Array.from(page.querySelectorAll<HTMLElement>(".desk"));
function select(active: string) {
  panels.forEach((panel) => {
    panel.hidden = panel.id !== active;
  });
  tabs
    .querySelectorAll("button")
    .forEach((button) =>
      button.setAttribute("aria-pressed", String(button.getAttribute("aria-controls") === active)),
    );
}
tabs.querySelectorAll("button").forEach((button) => {
  button.onclick = () => {
    const id = button.getAttribute("aria-controls")!;
    select(id);
    history.replaceState(history.state, "", "#" + id);
  };
});
function linkedPanel() {
  return panels.find((panel) => panel.id === location.hash.slice(1));
}
window.addEventListener("hashchange", () => {
  // The shared skip link also changes the hash. Preserve the selected example.
  const panel = linkedPanel();
  if (panel) select(panel.id);
});
select(linkedPanel()?.id ?? "research");
tabs.hidden = false;

const answer = page.querySelector<HTMLButtonElement>(".answer")!;
const solution = page.querySelector<HTMLElement>("#solution")!;
const hint = page.querySelector<HTMLElement>("#hint")!;
answer.hidden = false;
answer.onclick = () => {
  solution.hidden = !solution.hidden;
  hint.hidden = !solution.hidden;
  answer.textContent = solution.hidden ? "Reveal answer" : "Hide answer";
  answer.setAttribute("aria-expanded", String(!solution.hidden));
};

function choices(selector: string, change: (second: boolean) => void) {
  const group = page.querySelector<HTMLElement>(selector + " .selector")!;
  const buttons = group.querySelectorAll("button");
  group.hidden = false;
  buttons.forEach(
    (button, i) =>
      (button.onclick = () => {
        buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
        change(i === 1);
      }),
  );
  return buttons;
}
const chart = page.querySelector<HTMLElement>(".chart")!;
const toggle = chart.querySelector<HTMLButtonElement>(".switch-f")!;
const measure = page.querySelector<HTMLElement>(".measure")!;
const values = Array.from(chart.querySelectorAll(".g1 .stem b"), (b) => Number(b.textContent));
const options = choices("#analyze", (exclude) => {
  const included = exclude ? values.slice(0, -1) : values;
  const mean = included.reduce((a, b) => a + b) / included.length;
  chart.classList.toggle("omit", exclude);
  toggle.setAttribute("aria-label", exclude ? "Restore F" : "Exclude F");
  chart.querySelector<HTMLElement>(".g1 .mean")!.style.bottom = (100 * mean) / 28 + "%";
  chart.querySelector(".g1 strong")!.textContent = mean + " mm";
  measure.querySelector(".gap")!.textContent = String(mean - 15);
  measure.querySelector("small")!.hidden = !exclude;
});
toggle.hidden = false;
toggle.onclick = () => options[chart.classList.contains("omit") ? 0 : 1].click();

const calendar = page.querySelector<HTMLElement>("#code .result")!;
choices("#code", (fixed) => {
  calendar.classList.toggle("fixed", fixed);
  calendar.querySelector("mark")!.textContent = fixed ? "<=" : "<";
  calendar.querySelector(".week div:last-child span")!.textContent = fixed ? "7" : "–";
  calendar.querySelector(".test")!.textContent = fixed
    ? "7 of 7 days. The equals sign brings Sunday back."
    : "6 of 7 days. The loop stops just before day 7.";
});
