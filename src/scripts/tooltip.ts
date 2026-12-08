// Chart tooltips (design §5.5): a mark's <title> shown on hover and on tap. No imports.
type N = { tagName: string; parentElement: N | null; children: ArrayLike<N>; textContent: string | null; classList: { contains(c: string): boolean } };

const isTitle = (n: N) => n.tagName.toLowerCase() === 'title';

function titleOf(target: N | null): N | null {
  let chart: N | null = target;
  while (chart && !chart.classList.contains('chart')) chart = chart.parentElement;
  if (!target || !chart) return null;
  if (isTitle(target)) return target;
  for (let n: N | null = target; n && n !== chart; n = n.parentElement) {
    const t = Array.from(n.children).find(isTitle);
    if (t) return t;
  }
  return null;
}

export const tipText = (target: N | null): string | null => titleOf(target)?.textContent ?? null;

export function install(doc: Document): void {
  const tip = doc.createElement('div');
  tip.className = 'tooltip';
  tip.setAttribute('role', 'status');
  tip.hidden = true;
  doc.body.append(tip);
  let lifted: { title: Element; mark: Element } | null = null; // the native title tooltip would double ours
  const hide = () => {
    if (lifted) lifted.mark.prepend(lifted.title), (lifted = null);
    tip.hidden = true;
  };
  const show = (e: PointerEvent) => {
    if (lifted?.mark.contains(e.target as Node)) return; // still on the mark whose title is lifted
    const title = titleOf(e.target as unknown as N) as unknown as Element | null;
    if (!title) return hide();
    hide();
    tip.textContent = title.textContent;
    lifted = { title, mark: title.parentElement! };
    title.remove();
    tip.hidden = false;
    const x = Math.min(e.clientX + 12, doc.documentElement.clientWidth - tip.offsetWidth - 8);
    tip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, e.clientY - tip.offsetHeight - 12)}px)`;
  };
  doc.addEventListener('pointerover', show);
  doc.addEventListener('pointerdown', show);
  doc.addEventListener('pointerout', (e) => {
    if (!(e.relatedTarget as Element | null)?.closest?.('.chart')) hide();
  });
}
