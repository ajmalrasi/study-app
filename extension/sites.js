export function isSupportedSite(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "learn.deeplearning.ai" ||
      (url.hostname === "www.deeplearning.ai" && url.pathname.startsWith("/courses/")) ||
      url.hostname === "udemy.com" || url.hostname.endsWith(".udemy.com"));
  } catch { return false; }
}

export function isLessonUrl(value) {
  if (!isSupportedSite(value)) return false;
  const url = new URL(value);
  return ["learn.deeplearning.ai", "www.deeplearning.ai"].includes(url.hostname)
    ? /^\/courses\/[^/]+\/lesson\//.test(url.pathname)
    : /^\/course\/[^/]+\/learn\/lecture\/\d+(?:\/|$)/.test(url.pathname);
}
