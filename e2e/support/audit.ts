/**
 * Measurements a screenshot cannot give: what sticks out of the window, what is cut off, what is hard to read
 * and what is hard to hit with a thumb. Used by screens.spec.ts, which writes them next to each picture.
 */
import type { Page } from '@playwright/test';

export interface AuditFinding {
  kind: 'offscreen' | 'clipped' | 'contrast' | 'touch';
  /** the element, as a tag and the start of its text or label */
  what: string;
  detail: string;
  /** the tag of the element */
  tag: string;
  /** where on the page it sits: the nearest header, nav, footer, dialog, menu or main */
  region: string;
  /** true when the element has text or a label of its own (a decorative shape has none) */
  labelled: boolean;
}

export async function auditPage(page: Page, options: { touch: boolean }): Promise<AuditFinding[]> {
  return page.evaluate(({ touch }) => {
    const findings: { kind: 'offscreen' | 'clipped' | 'contrast' | 'touch'; what: string; detail: string; tag: string; region: string; labelled: boolean }[] = [];
    const add = (kind: 'offscreen' | 'clipped' | 'contrast' | 'touch', el: Element, detail: string): void => {
      const landmark = el.closest('header, nav, footer, [role="dialog"], [role="menu"], main');
      const region = landmark ? (landmark.getAttribute('role') ?? landmark.tagName.toLowerCase()) : 'page';
      const labelled = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().length > 0;
      findings.push({ kind, what: describe(el), detail, tag: el.tagName.toLowerCase(), region, labelled });
    };
    const viewportWidth = document.documentElement.clientWidth;

    const describe = (el: Element): string => {
      const text = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 50);
      return `<${el.tagName.toLowerCase()}> "${text}"`;
    };
    const isVisible = (el: Element): boolean => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return false;
      // Screen-reader-only text is 1px by design.
      if (rect.width <= 1 && rect.height <= 1) return false;
      return true;
    };
    const scrollsSideways = (el: Element | null): boolean => {
      for (let node = el; node && node !== document.body; node = node.parentElement) {
        const overflowX = getComputedStyle(node).overflowX;
        if ((overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth > node.clientWidth) return true;
      }
      return false;
    };
    const hiddenByAncestor = (el: Element): boolean => {
      for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.overflowX === 'hidden' || style.overflowX === 'clip') {
          const outer = node.getBoundingClientRect();
          const inner = el.getBoundingClientRect();
          if (inner.left >= outer.right || inner.right <= outer.left) return true;
        }
      }
      return false;
    };

    const parseColor = (value: string): [number, number, number, number] | null => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return null;
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = '#000';
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r ?? 0, g ?? 0, b ?? 0, (a ?? 255) / 255];
    };
    const luminance = ([r, g, b]: [number, number, number]): number => {
      const channel = (v: number): number => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const blend = (top: [number, number, number, number], bottom: [number, number, number]): [number, number, number] => [
      top[0] * top[3] + bottom[0] * (1 - top[3]),
      top[1] * top[3] + bottom[1] * (1 - top[3]),
      top[2] * top[3] + bottom[2] * (1 - top[3]),
    ];
    /** The colour behind an element, or null when a gradient or picture makes it unknowable. */
    const backgroundOf = (el: Element): [number, number, number] | null => {
      const layers: [number, number, number, number][] = [];
      for (let node: Element | null = el; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.backgroundImage !== 'none') return null;
        const color = parseColor(style.backgroundColor);
        if (color && color[3] > 0) {
          layers.push(color);
          if (color[3] >= 1) break;
        }
      }
      let result: [number, number, number] = [255, 255, 255];
      for (const layer of layers.reverse()) result = blend(layer, result);
      return result;
    };

    const all = Array.from(document.querySelectorAll('body *'));
    const seenText = new Set<string>();
    for (const el of all) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);

      // 1. Sticking out of the window (unless it sits in something that scrolls sideways on purpose).
      if ((rect.right > viewportWidth + 1 || rect.left < -1) && !scrollsSideways(el) && !hiddenByAncestor(el) && style.position !== 'fixed') {
        add('offscreen', el, `left ${Math.round(rect.left)} right ${Math.round(rect.right)} of ${viewportWidth}`);
      }

      const ownText = Array.from(el.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? '')
        .join('')
        .trim();

      // 2. Text cut off without an ellipsis or a line clamp to say so.
      if (ownText.length > 0 && el.scrollWidth > el.clientWidth + 1 && (style.overflowX === 'hidden' || style.overflowX === 'clip')) {
        const intended = style.textOverflow === 'ellipsis' || style.webkitLineClamp !== 'none';
        if (!intended) add('clipped', el, `${el.scrollWidth}px of text in ${el.clientWidth}px`);
      }

      // 3. Contrast of text against what is behind it.
      if (ownText.length > 0) {
        const color = parseColor(style.color);
        const background = backgroundOf(el);
        if (color && background) {
          let opacity = 1;
          for (let node: Element | null = el; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
          const foreground = blend([color[0], color[1], color[2], color[3] * opacity], background);
          const l1 = luminance(foreground);
          const l2 = luminance(background);
          const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          const size = Number.parseFloat(style.fontSize);
          const bold = Number(style.fontWeight) >= 600;
          const large = size >= 24 || (size >= 18.66 && bold);
          const disabled = el.closest('[disabled], [aria-disabled="true"]') !== null;
          const needed = large ? 3 : 4.5;
          if (!disabled && ratio < needed) {
            const key = `${style.color}|${background.join(',')}|${Math.round(size)}`;
            if (!seenText.has(key)) {
              seenText.add(key);
              add('contrast', el, `${ratio.toFixed(2)}:1 (needs ${needed}), ${style.color} on rgb(${background.map(Math.round).join(', ')}), ${Math.round(size)}px`);
            }
          }
        }
      }
    }

    // 4. Touch targets: the hit area, counting a pseudo-element that extends it.
    if (touch) {
      const interactive = Array.from(document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="radio"], [role="menuitem"], summary'));
      for (const el of interactive) {
        if (!isVisible(el) || (el as HTMLButtonElement).disabled) continue;
        const rect = el.getBoundingClientRect();
        let width = rect.width;
        let height = rect.height;
        for (const pseudo of ['::before', '::after']) {
          const style = getComputedStyle(el, pseudo);
          if (style.content === 'none' || style.position !== 'absolute') continue;
          width = Math.max(width, Number.parseFloat(style.width) || 0);
          height = Math.max(height, Number.parseFloat(style.height) || 0);
        }
        // A native checkbox or radio inside a label is hit through the label.
        const label = el.closest('label');
        if (label) {
          const outer = label.getBoundingClientRect();
          width = Math.max(width, outer.width);
          height = Math.max(height, outer.height);
        }
        // A link in a sentence is text, not a control: WCAG exempts inline targets.
        const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && (el.parentElement?.textContent ?? '').trim().length > (el.textContent ?? '').trim().length + 10;
        if (inline) continue;
        if (width < 43.5 || height < 43.5) {
          add('touch', el, `${Math.round(width)}x${Math.round(height)}`);
        }
      }
    }
    return findings;
  }, options);
}
