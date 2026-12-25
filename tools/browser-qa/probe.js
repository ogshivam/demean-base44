// Runs inside the page. Everything the matrix measures about one screen.
// Kept as one function so it can be handed to page.evaluate unchanged.
module.exports = function probe({ localeKeys, minTarget }) {
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) !== 0;
  };
  const label = (el) => (el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || el.type || el.tagName).trim().replace(/\s+/g, " ").slice(0, 32);
  const viewport = document.documentElement.clientWidth;

  // The app clips horizontal overflow on html and body. That hides defects, so
  // the probe measures with the clip lifted and names the element at fault.
  const lift = document.createElement("style");
  lift.textContent = "html,body{overflow-x:visible!important}";
  document.head.appendChild(lift);
  const overflow = document.documentElement.scrollWidth - viewport;
  const offenders = [];
  if (overflow > 1) {
    for (const el of document.querySelectorAll("body *")) {
      if (!visible(el)) continue;
      const box = el.getBoundingClientRect();
      if (box.right > viewport + 1 || box.left < -1) {
        // Skip anything inside a region that is meant to scroll sideways.
        let scroller = el.parentElement;
        let inScroller = false;
        while (scroller && scroller !== document.body) {
          const ox = getComputedStyle(scroller).overflowX;
          if (ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") { inScroller = true; break; }
          scroller = scroller.parentElement;
        }
        if (!inScroller) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 3).join(".")} [${Math.round(box.left)}..${Math.round(box.right)}]`);
      }
      if (offenders.length >= 5) break;
    }
  }
  lift.remove();

  // Text cut off by a box that neither scrolls nor ellipsises on purpose.
  const clipped = [];
  for (const el of document.querySelectorAll("button, a, [role=button], label, h1, h2, h3, th, td, span, p")) {
    if (!visible(el) || !el.innerText?.trim()) continue;
    const style = getComputedStyle(el);
    if (style.overflowX !== "hidden" && style.overflowX !== "clip") continue;
    if (style.textOverflow === "ellipsis") continue;
    if (el.scrollWidth > el.clientWidth + 2) clipped.push(`${el.tagName.toLowerCase()}:"${label(el)}" ${el.scrollWidth}>${el.clientWidth}`);
    if (clipped.length >= 5) break;
  }

  const interactive = [...document.querySelectorAll("a[href], button, [role=button], [role=tab], [role=switch], [role=checkbox], input:not([type=hidden]), select, textarea, summary")].filter(visible);
  const small = [];
  const unnamed = [];
  for (const el of interactive) {
    const box = el.getBoundingClientRect();
    const inline = el.tagName === "A" && getComputedStyle(el).display === "inline" && el.parentElement?.innerText.trim().length > (el.innerText || "").trim().length + 8;
    if (!inline && (box.height < minTarget || box.width < minTarget)) {
      // A small control inside a label inherits the label's target.
      const host = el.closest("label");
      const hostBox = host?.getBoundingClientRect();
      if (!(hostBox && hostBox.height >= minTarget && hostBox.width >= minTarget)) small.push(`${el.tagName.toLowerCase()}:"${label(el)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
    const name = (el.innerText || "").trim() || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.getAttribute("title") || el.labels?.length || el.getAttribute("placeholder") || el.querySelector?.("img[alt]:not([alt=''])");
    if (!name) unnamed.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 2).join(".")}`);
  }

  // Fixed bars that sit over the last thing on the page.
  const fixedBottom = [...document.querySelectorAll("body *")].filter((el) => {
    if (!visible(el)) return false;
    const style = getComputedStyle(el);
    if (style.position !== "fixed") return false;
    const box = el.getBoundingClientRect();
    return box.bottom >= innerHeight - 2 && box.width > viewport * 0.6 && box.height < innerHeight * 0.6;
  });
  let hiddenByBar = null;
  if (fixedBottom.length) {
    const barTop = Math.min(...fixedBottom.map((el) => el.getBoundingClientRect().top));
    const pageBottom = document.documentElement.scrollHeight;
    const last = interactive.filter((el) => !fixedBottom.some((bar) => bar.contains(el))).at(-1);
    if (last) {
      const absoluteBottom = last.getBoundingClientRect().bottom + scrollY;
      // Scrolled to the very end, the last control must clear the bar.
      const finalPosition = absoluteBottom - (pageBottom - innerHeight);
      if (finalPosition > barTop + 1) hiddenByBar = `"${label(last)}" ends ${Math.round(finalPosition - barTop)}px under the fixed bar`;
    }
  }

  // A translation key printed raw: camelCase text that is itself a locale key.
  const rawKeys = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const keySet = new Set(localeKeys);
  while (walker.nextNode()) {
    const text = walker.currentNode.nodeValue.trim();
    if (text.length > 3 && text.length < 60 && /^[a-z]+[A-Z][A-Za-z0-9]*$/.test(text) && keySet.has(text) && visible(walker.currentNode.parentElement)) rawKeys.push(text);
    if (rawKeys.length >= 5) break;
  }

  // Text contrast against the nearest painted background (WCAG 1.4.3).
  // Backgrounds that are images or gradients cannot be read this way and are
  // skipped, so this under-reports rather than inventing failures.
  const parse = (value) => {
    const parts = value.match(/[\d.]+/g)?.map(Number);
    if (!parts || parts.length < 3) return null;
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const over = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
  const luminance = ({ r, g, b }) => {
    const channel = (value) => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const backgroundOf = (el) => {
    const layers = [];
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== "none") return null;
      const color = parse(style.backgroundColor);
      if (color && color.a > 0) { layers.push(color); if (color.a === 1) break; }
    }
    let result = { r: 255, g: 255, b: 255, a: 1 };
    for (const layer of layers.reverse()) result = over(layer, result);
    return result;
  };
  const lowContrast = [];
  const seenContrast = new Set();
  const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (textWalker.nextNode()) {
    const node = textWalker.currentNode;
    const text = node.nodeValue.trim();
    const el = node.parentElement;
    if (text.length < 2 || !el || !visible(el) || el.closest("[aria-hidden=true], [disabled], [aria-disabled=true]")) continue;
    const style = getComputedStyle(el);
    const background = backgroundOf(el);
    const foreground = parse(style.color);
    if (!background || !foreground) continue;
    const painted = over({ ...foreground, a: foreground.a * Number(style.opacity || 1) }, background);
    const a = luminance(painted); const b = luminance(background);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) {
      const key = `${style.color}|${style.backgroundColor}|${Math.round(size)}`;
      if (!seenContrast.has(key)) { seenContrast.add(key); lowContrast.push(`"${text.slice(0, 28)}" ${ratio.toFixed(2)}:1 (${Math.round(size)}px)`); }
    }
    if (lowContrast.length >= 6) break;
  }

  const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible).map((el) => Number(el.tagName[1]));
  let headingSkip = null;
  for (let i = 1; i < headings.length; i += 1) if (headings[i] - headings[i - 1] > 1) { headingSkip = `h${headings[i - 1]} to h${headings[i]}`; break; }

  const body = document.body.innerText || "";
  return {
    path: location.pathname,
    title: document.title,
    h1: [...document.querySelectorAll("h1")].filter(visible).map((el) => el.innerText.trim().slice(0, 60)),
    textLength: body.trim().length,
    errorScreen: /something went wrong|ran into a problem|could not be loaded|कुछ गलत हो गया/i.test(body) ? body.trim().slice(0, 120) : null,
    overflow: overflow > 1 ? overflow : 0,
    offenders,
    clipped,
    small,
    unnamed: unnamed.slice(0, 5),
    hiddenByBar,
    rawKeys,
    headingSkip,
    lowContrast,
    imagesWithoutAlt: [...document.querySelectorAll("img")].filter((img) => visible(img) && !img.hasAttribute("alt")).length,
    brokenImages: [...document.querySelectorAll("img")].filter((img) => visible(img) && img.complete && img.naturalWidth === 0).length,
    lang: document.documentElement.lang || null,
    scrollHeight: document.documentElement.scrollHeight,
  };
};
