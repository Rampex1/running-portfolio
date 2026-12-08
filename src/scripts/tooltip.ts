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

// A touch tooltip stays until the next tap elsewhere (touch fires pointerout right after the finger lifts);
// a mouse tooltip goes when the pointer leaves the chart. Esc, a cancelled pointer or a scroll hide either.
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
    const w = doc.documentElement.clientWidth;
    const x = Math.max(8, Math.min(e.clientX + 12, w - tip.offsetWidth - 8));
    const above = e.clientY - tip.offsetHeight - 12;
    tip.style.transform = `translate(${x}px, ${above >= 8 ? above : e.clientY + 20}px)`; // below the pointer when there's no room above
  };
  doc.addEventListener('pointerover', show);
  doc.addEventListener('pointerdown', show);
  doc.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'mouse' && !(e.relatedTarget as Element | null)?.closest?.('.chart')) hide();
  });
  doc.addEventListener('pointercancel', hide);
  doc.addEventListener('scroll', hide, { capture: true, passive: true });
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
}
