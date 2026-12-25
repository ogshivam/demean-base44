// Runs inside the page. Everything the matrix measures about one screen.
// Kept as one function so it can be handed to page.evaluate unchanged.
module.exports = function probe({ localeKeys, minTarget, english = null, target = null, ready = null }) {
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
  // Opacity is not inherited in computed style, so a dimmed ancestor (a
  // disabled button around a span) has to be multiplied in by hand.
  const opacityOf = (el) => {
    let value = 1;
    for (let node = el; node; node = node.parentElement) value *= Number(getComputedStyle(node).opacity || 1);
    return value;
  };
  const ratioOf = (foreground, background, opacity) => {
    const painted = over({ ...foreground, a: foreground.a * opacity }, background);
    const a = luminance(painted); const b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  // Which kind of thing the text belongs to, so a run can say it covered
  // buttons, errors, badges, navigation and dialogs and not only paragraphs.
  const categoryOf = (el) => {
    if (el.closest("[role=dialog], [role=alertdialog]")) return "dialog";
    if (el.closest("[role=alert], [aria-invalid=true]") || /destructive/.test(String(el.className))) return "error";
    if (el.closest("button, [role=button], [role=tab], [role=switch]")) return "button";
    if (el.closest("nav")) return "navigation";
    const host = el.closest("span, div, p, a");
    if (host && /badge|rounded-full/.test(String(host.className)) && parseFloat(getComputedStyle(host).fontSize) <= 13) return "badge";
    return "text";
  };
  const lowContrast = [];
  const disabledContrast = [];
  const contrastCovered = {};
  const seenContrast = new Set();
  const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (textWalker.nextNode()) {
    const node = textWalker.currentNode;
    const text = node.nodeValue.trim();
    const el = node.parentElement;
    if (text.length < 2 || !el || !visible(el) || el.closest("[aria-hidden=true]")) continue;
    const style = getComputedStyle(el);
    const background = backgroundOf(el);
    const foreground = parse(style.color);
    if (!background || !foreground) continue;
    const inactive = Boolean(el.closest("[disabled], [aria-disabled=true]"));
    const category = inactive ? "disabled" : categoryOf(el);
    contrastCovered[category] = (contrastCovered[category] || 0) + 1;
    const ratio = ratioOf(foreground, background, opacityOf(el));
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) {
      const key = `${category}|${style.color}|${style.backgroundColor}|${Math.round(size)}`;
      if (seenContrast.has(key)) continue;
      seenContrast.add(key);
      const line = `[${category}] "${text.slice(0, 28)}" ${ratio.toFixed(2)}:1 (${Math.round(size)}px)`;
      if (inactive) { if (disabledContrast.length < 6) disabledContrast.push(line); }
      else if (lowContrast.length < 8) lowContrast.push(line);
    }
  }
  // Placeholder text is painted by a pseudo-element the walker never visits.
  for (const el of document.querySelectorAll("input[placeholder], textarea[placeholder]")) {
    if (!visible(el) || el.value || el.disabled) continue;
    const foreground = parse(getComputedStyle(el, "::placeholder").color);
    const background = backgroundOf(el);
    if (!foreground || !background) continue;
    contrastCovered.placeholder = (contrastCovered.placeholder || 0) + 1;
    const ratio = ratioOf(foreground, background, opacityOf(el) * Number(getComputedStyle(el, "::placeholder").opacity || 1));
    const key = `placeholder|${getComputedStyle(el, "::placeholder").color}|${getComputedStyle(el).backgroundColor}`;
    if (ratio < 4.5 && !seenContrast.has(key) && lowContrast.length < 8) { seenContrast.add(key); lowContrast.push(`[placeholder] "${el.getAttribute("placeholder").slice(0, 28)}" ${ratio.toFixed(2)}:1`); }
  }

  const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible).map((el) => Number(el.tagName[1]));
  let headingSkip = null;
  for (let i = 1; i < headings.length; i += 1) if (headings[i] - headings[i - 1] > 1) { headingSkip = `h${headings[i - 1]} to h${headings[i]}`; break; }

  // The language the page is really in, measured after hydration.
  let devanagari = 0; let latin = 0;
  const untranslated = [];
  const sampleLabels = [];
  const reverse = new Map();
  if (english && target) for (const [key, value] of Object.entries(english)) if (target[key] && target[key] !== value && value.length >= 4) reverse.set(value, key);
  const langWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (langWalker.nextNode()) {
    const node = langWalker.currentNode;
    const text = node.nodeValue.trim();
    if (!text || !node.parentElement || !visible(node.parentElement) || node.parentElement.closest("input, textarea, select, script, style")) continue;
    devanagari += (text.match(/[\u0900-\u097F]/g) || []).length;
    latin += (text.match(/[A-Za-z]/g) || []).length;
    // English on screen that this language has its own words for.
    if (reverse.has(text) && untranslated.length < 8 && !untranslated.some((item) => item.startsWith(`"${text.slice(0, 40)}"`))) untranslated.push(`"${text.slice(0, 40)}" (${reverse.get(text)})`);
  }
  for (const el of document.querySelectorAll("h1, nav a, main button, main a")) {
    if (sampleLabels.length >= 6) break;
    const text = (el.innerText || "").trim().replace(/\s+/g, " ");
    if (visible(el) && text.length > 1 && !sampleLabels.includes(text.slice(0, 40))) sampleLabels.push(text.slice(0, 40));
  }

  // What the route must show before it counts as itself (readiness.js).
  const anyVisible = (selector) => { try { return [...document.querySelectorAll(selector)].some(visible); } catch { return false; } };
  const unmet = (list) => (list || []).filter((entry) => !(Array.isArray(entry) ? entry : [entry]).some(anyVisible)).map((entry) => (Array.isArray(entry) ? entry.join(" | ") : entry));
  const loadingScreen = [...document.querySelectorAll("[data-loading-screen]")].find(visible);
  const busy = [...document.querySelectorAll("main [aria-busy=true]")].filter(visible).length;
  const root = document.documentElement;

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
    disabledContrast,
    contrastCovered,
    devanagariShare: devanagari + latin ? devanagari / (devanagari + latin) : null,
    untranslated,
    sampleLabels,
    ready: ready ? { missing: unmet(ready.present), primaryMissing: unmet(ready.primary) } : null,
    loading: loadingScreen ? `loading screen "${(loadingScreen.innerText || "").trim().slice(0, 40)}"` : busy ? `${busy} region(s) still busy` : null,
    notFound: Boolean([...document.querySelectorAll("[data-not-found]")].find(visible)),
    errorBoundary: Boolean([...document.querySelectorAll("[data-error-boundary]")].find(visible)),
    display: {
      textSizeAttr: root.getAttribute("data-patient-text-size"),
      contrastAttr: root.getAttribute("data-patient-contrast"),
      rootFontPx: parseFloat(getComputedStyle(root).fontSize),
      prefersContrastMore: matchMedia("(prefers-contrast: more)").matches,
      forcedColors: matchMedia("(forced-colors: active)").matches,
    },
    imagesWithoutAlt: [...document.querySelectorAll("img")].filter((img) => visible(img) && !img.hasAttribute("alt")).length,
    brokenImages: [...document.querySelectorAll("img")].filter((img) => visible(img) && img.complete && img.naturalWidth === 0).length,
    lang: document.documentElement.lang || null,
    scrollHeight: document.documentElement.scrollHeight,
  };
};
