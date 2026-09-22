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
    "recientes",
    "recenti",
    "recentes",
    "последние",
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

  function getSectionTitle(section) {
    const selectors = [
      "yt-shelf-header-layout h2",
      "ytd-rich-shelf-renderer #title",
      "#title-text",
      "#title",
      "h2 span",
      "span#title",
    ];
    for (const sel of selectors) {
      const els = section.querySelectorAll(sel);
      for (const el of els) {
        const text = (el.textContent || "").trim();
        if (text) return text;
      }
    }
    return "";
  }

  function isShortsShelf(section) {
    if (
      section.querySelector("ytd-rich-shelf-renderer[is-shorts], [is-shorts]")
    ) {
      return true;
    }
    if (
      section.matches?.(
        "ytd-rich-shelf-renderer[is-shorts], ytm-rich-shelf-renderer[is-shorts]",
      )
    ) {
      return true;
    }
    return matchesAny(getSectionTitle(section), SHORTS_TITLES);
  }

  function shouldHideSection(section) {
    if (!isSubsPage()) return false;

    const title = getSectionTitle(section);

    // Never hide the chronological "Latest" block.
    if (matchesAny(title, LATEST_TITLES)) return false;

    if (settings.hideShorts && isShortsShelf(section)) return true;

    if (settings.hideMostRelevant && matchesAny(title, MOST_RELEVANT)) {
      return true;
    }

    if (settings.hideExploreTopics && matchesAny(title, EXPLORE_TOPICS)) {
      return true;
    }

    return false;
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

  function cleanFeed() {
    applyHtmlFlags();
    if (!isSubsPage()) return;

    try {
      const sections = document.querySelectorAll(
        "ytd-rich-section-renderer, ytd-reel-shelf-renderer, ytm-rich-section-renderer, ytm-rich-shelf-renderer",
      );
      sections.forEach((section) => {
        section.toggleAttribute(HIDE_ATTR, shouldHideSection(section));
      });

      if (settings.hideIndividualShorts) {
        const items = document.querySelectorAll(
          "ytd-browse[page-subtype='subscriptions'] ytd-rich-item-renderer, ytd-browse[page-subtype='subscriptions'] ytm-rich-item-renderer",
        );
        items.forEach((item) => {
          // Don't touch items that live inside a shelf we're already handling.
          if (
            item.closest("ytd-rich-shelf-renderer, ytm-rich-shelf-renderer")
          ) {
            return;
          }
          item.toggleAttribute(HIDE_ATTR, isShortsItem(item));
        });
      } else {
        document
          .querySelectorAll(
            `ytd-rich-item-renderer[${HIDE_ATTR}], ytm-rich-item-renderer[${HIDE_ATTR}]`,
          )
          .forEach((el) => el.removeAttribute(HIDE_ATTR));
      }
    } catch (_) {
      // YouTube DOM churn — ignore transient query errors.
    }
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
