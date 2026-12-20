"use strict";

const STYLE_ID = "__seo_beginner_helper_style__";
const MARK_CLASS = "__seo_beginner_mark__";
const MARK_TYPES = {
  headings: "__seo_beginner_mark_heading__",
  alt: "__seo_beginner_mark_alt__",
  nofollow: "__seo_beginner_mark_nofollow__"
};

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .${MARK_CLASS} {
      outline: 3px solid #ef4444 !important;
      outline-offset: 3px !important;
      position: relative !important;
    }
    .${MARK_TYPES.headings} {
      outline-color: #2563eb !important;
    }
    .${MARK_TYPES.alt} {
      outline-color: #ef4444 !important;
    }
    .${MARK_TYPES.nofollow} {
      outline-color: #a16207 !important;
    }
    .${MARK_CLASS}::after {
      content: attr(data-seo-helper-label);
      position: absolute !important;
      left: 0 !important;
      top: -26px !important;
      z-index: 2147483647 !important;
      background: #111827 !important;
      color: #fff !important;
      border-radius: 6px !important;
      padding: 4px 7px !important;
      font: 12px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif !important;
      white-space: nowrap !important;
    }
  `;
  document.head.appendChild(style);
}

function clearMarks() {
  document.querySelectorAll(`.${MARK_CLASS}`).forEach((el) => {
    el.classList.remove(MARK_CLASS);
    Object.values(MARK_TYPES).forEach((typeClass) => el.classList.remove(typeClass));
    el.removeAttribute("data-seo-helper-label");
  });
}

function addMarker(el, typeClass, label) {
  const current = (el.getAttribute("data-seo-helper-label") || "").split(" · ").filter(Boolean);
  if (!current.includes(label)) current.push(label);
  el.classList.add(MARK_CLASS, typeClass);
  el.setAttribute("data-seo-helper-label", current.join(" · "));
}

function markMissingAlt() {
  ensureStyle();
  document.querySelectorAll("img").forEach((img) => {
    const alt = img.getAttribute("alt");
    if (!alt || !alt.trim()) {
      addMarker(img, MARK_TYPES.alt, "缺少 alt");
    }
  });
}

function markHeadings() {
  ensureStyle();
  document.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach((heading) => {
    addMarker(heading, MARK_TYPES.headings, heading.tagName.toUpperCase());
  });
}

function markNofollow() {
  ensureStyle();
  document.querySelectorAll("a[href]").forEach((link) => {
    const rel = (link.getAttribute("rel") || "").toLowerCase();
    if (/\bnofollow\b/.test(rel)) {
      addMarker(link, MARK_TYPES.nofollow, "nofollow");
    }
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === "mark-missing-alt") markMissingAlt();
  if (message && message.type === "mark-headings") markHeadings();
  if (message && message.type === "mark-nofollow") markNofollow();
  if (message && message.type === "clear-marks") clearMarks();
  sendResponse({ ok: true });
});
