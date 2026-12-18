(() => {
  "use strict";

  const SUBS_PATH = "/feed/subscriptions";
  const HIDE_ATTR = "data-cys-hide";
  const DEBOUNCE_MS = 60;

  const DEFAULTS = {
    hideMostRelevant: true,
    hideShorts: true,
    hideExploreTopics: true,
    hideIndividualShorts: true,
  };

  // Localized shelf titles YouTube uses for noisy sections.
  const MOST_RELEVANT = [
    "most relevant",
    "関連が強い",
    "relevantes",
    "les plus pertinentes",
    "am relevantesten",
    "más relevantes",
    "più rilevanti",
    "mais relevantes",
    "наиболее релевантные",
    "najbardziej trafne",
    "mest relevanta",
    "mest relevante",
    "meest relevant",
  ];

  const SHORTS_TITLES = ["shorts", "ショート", "kortfilmer", "kurzvideos"];

  const EXPLORE_TOPICS = [
    "explore more topics",
    "その他のトピック",
    "utforska fler ämnen",
    "weitere themen erkunden",
    "explorer d'autres sujets",
  ];

  // "Latest" / chronological headers — keep these, never hide.
  const LATEST_TITLES = [
    "latest",
    "senaste",
    "最新",
    "neueste",
    "récents",
    "récentes",
    "recientes",
    "recenti",
    "recentes",
    "последние",
    "najnowsze",
    "nyeste",
    "nieuwste",
  ];

  let settings = { ...DEFAULTS };

  function isSubsPage() {
    return location.pathname.startsWith(SUBS_PATH);
  }

  function normalize(text) {
    return (text || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function matchesAny(text, list) {
    const n = normalize(text);
    if (!n) return false;
    return list.some((t) => n === t || n.includes(t));
  }

  // Outer wrapper first, then the shelf itself, so empty wrappers don't linger.
  const SECTION_SELS = [
    "ytd-rich-section-renderer, ytm-rich-section-renderer",
    "ytd-rich-shelf-renderer, ytm-rich-shelf-renderer, ytd-reel-shelf-renderer, ytd-shelf-renderer",
  ];
  const ITEM_SEL =
    "ytd-rich-item-renderer, ytm-rich-item-renderer, yt-lockup-view-model";

  // Nearest known section around el that doesn't also hold the "Latest" block.
  function sectionOf(el, latest) {
    for (const sel of SECTION_SELS) {
      const section = el.closest(sel);
      if (section && !latest.some((l) => section.contains(l))) return section;
    }
    return null;
  }

  // Short text nodes on the page (shelf titles), skipping video cards so a
  // video title never counts. Works whatever markup YouTube uses for headers.
  function findTitles(root, candidates) {
    const titles = [];
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode: (n) =>
          n.nodeType === Node.TEXT_NODE
            ? NodeFilter.FILTER_ACCEPT
            : n.matches(ITEM_SEL)
              ? NodeFilter.FILTER_REJECT
              : NodeFilter.FILTER_SKIP,
      },
    );
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = normalize(n.data);
      if (
        text &&
        text.length <= 40 &&
        n.parentElement &&
        matchesAny(text, candidates)
      ) {
        titles.push({ el: n.parentElement, text });
      }
    }
    return titles;
  }

  function isShortsItem(item) {
    const link =
      item.querySelector('a[href*="/shorts/"]') ||
      item.querySelector('a[href^="/shorts"]');
    if (link) return true;

    // Thumbnail overlay badge used for Shorts in some layouts.
    if (
      item.querySelector(
        "ytd-thumbnail-overlay-time-status-renderer[overlay-style='SHORTS']",
      )
    ) {
      return true;
    }

    return false;
  }

  function applyHtmlFlags() {
    const html = document.documentElement;
    if (!html) return;

    html.toggleAttribute("data-cys-active", isSubsPage());
    html.toggleAttribute("data-cys-hide-shorts", !!settings.hideShorts);
  }

  function collectHidden(hide) {
    const root =
      document.querySelector("ytd-browse[page-subtype='subscriptions']") ||
      document.querySelector("ytd-page-manager, ytm-browse") ||
      document.body;
    if (!root) return;

    const junk = [
      ...(settings.hideMostRelevant ? MOST_RELEVANT : []),
      ...(settings.hideShorts ? SHORTS_TITLES : []),
      ...(settings.hideExploreTopics ? EXPLORE_TOPICS : []),
    ];
    const titles = findTitles(root, [...LATEST_TITLES, ...junk]);
    // Never hide the chronological "Latest" block.
    const latest = titles
      .filter((t) => matchesAny(t.text, LATEST_TITLES))
      .map((t) => t.el);

    for (const { el, text } of titles) {
      if (!matchesAny(text, junk) || matchesAny(text, LATEST_TITLES)) continue;
      const section = sectionOf(el, latest);
      if (section) hide.add(section);
    }

    if (settings.hideShorts) {
      root
        .querySelectorAll(
          "ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], ytm-rich-shelf-renderer[is-shorts]",
        )
        .forEach((el) => {
          const section = sectionOf(el, latest);
          if (section) hide.add(section);
        });
    }

    if (settings.hideIndividualShorts) {
      root
        .querySelectorAll("ytd-rich-item-renderer, ytm-rich-item-renderer")
        .forEach((item) => {
          // Items inside a shelf are handled with their shelf.
          if (item.closest(SECTION_SELS[1])) return;
          if (isShortsItem(item)) hide.add(item);
        });
    }
  }

  function cleanFeed() {
    applyHtmlFlags();

    const hide = new Set();
    if (isSubsPage()) {
      try {
        collectHidden(hide);
      } catch (_) {
        // YouTube DOM churn - ignore transient query errors.
      }
    }

    document.querySelectorAll(`[${HIDE_ATTR}]`).forEach((el) => {
      if (!hide.has(el)) el.removeAttribute(HIDE_ATTR);
    });
    hide.forEach((el) => el.setAttribute(HIDE_ATTR, ""));
  }

  function debounce(fn, ms) {
    let timer = null;
    return (...args) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        fn(...args);
      }, ms);
    };
  }

  const debouncedClean = debounce(cleanFeed, DEBOUNCE_MS);

  function loadSettings(cb) {
    try {
      chrome.storage.sync.get(DEFAULTS, (stored) => {
        settings = { ...DEFAULTS, ...stored };
        cb?.();
      });
    } catch (_) {
      settings = { ...DEFAULTS };
      cb?.();
    }
  }

  // Prefer hiding ASAP to reduce flash of junk shelves.
  applyHtmlFlags();

  loadSettings(() => {
    cleanFeed();
  });

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      let touched = false;
      for (const key of Object.keys(changes)) {
        if (key in settings) {
          settings[key] = changes[key].newValue;
          touched = true;
        }
      }
      if (touched) cleanFeed();
    });
  } catch (_) {}

  const startObserving = () => {
    const root = document.documentElement || document.body;
    if (!root) return;
    const observer = new MutationObserver(debouncedClean);
    observer.observe(root, { childList: true, subtree: true });
  };

  if (document.documentElement) {
    startObserving();
  } else {
    document.addEventListener("DOMContentLoaded", startObserving, {
      once: true,
    });
  }

  window.addEventListener("yt-navigate-finish", cleanFeed);
  window.addEventListener("yt-page-data-fetched", cleanFeed);
  window.addEventListener("popstate", cleanFeed);
})();
