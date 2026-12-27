import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;
const PAGE_CACHE_SIZE = 32;

export function resolveInitialPage(pages, target, locatedPageId, savedPageId) {
  const byId = (id) => pages.findIndex((page) => page.page_id === Number(id));
  const { page_id, title_id, page_number, page_type, full_text_id } = target || {};
  if (page_id || title_id || page_type || full_text_id) {
    const matchesNumber = (page) =>
      page.page_number === Number(page_number) && page.page_type === page_type;
    return [
      byId(locatedPageId),
      pages.findIndex((page) => page.title_id === Number(title_id) && matchesNumber(page)),
      byId(page_id),
      pages.findIndex(matchesNumber),
      pages.findIndex((page) => page.title_id === Number(title_id)),
    ].find((index) => index >= 0) ?? 0;
  }
  return Math.max(0, byId(savedPageId));
}

export function usePageContents(docId, pages, currentPageIndex) {
  const cache = useRef(new Map());
  const inFlight = useRef(new Map());
  const session = useRef(null);
  const [loaded, setLoaded] = useState(null);
  const [failedPageId, setFailedPageId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const pageId = pages[currentPageIndex]?.page_id;
  const previousId = pages[currentPageIndex - 1]?.page_id;
  const nextId = pages[currentPageIndex + 1]?.page_id;

  useEffect(() => {
    const controller = new AbortController();
    const cached = cache.current;
    const pending = inFlight.current;
    session.current = controller;
    return () => {
      controller.abort();
      cached.clear();
      pending.clear();
    };
  }, []);

  const requestPages = useCallback((ids) => {
    const cached = cache.current;
    const pending = inFlight.current;
    const { signal } = session.current;
    const request = axios.get(`${API_BASE_URL}/read/docs/${docId}/pages/content/`, {
      params: { page_ids: ids.join(",") },
      signal,
    }).then(({ data }) => {
      const received = new Map(data.map((page) => [page.page_id, page]));
      if (!signal.aborted) {
        received.forEach((page, id) => {
          cached.delete(id);
          cached.set(id, page);
        });
        while (cached.size > PAGE_CACHE_SIZE) cached.delete(cached.keys().next().value);
      }
      return received;
    }).finally(() => {
      ids.forEach((id) => {
        if (pending.get(id) === request) pending.delete(id);
      });
    });
    ids.forEach((id) => pending.set(id, request));
    return request;
  }, [docId]);

  useEffect(() => {
    if (pageId == null) return;
    let active = true;
    const cached = cache.current;
    const pending = inFlight.current;

    const cachedPage = cached.get(pageId);
    if (cachedPage) {
      cached.delete(pageId);
      cached.set(pageId, cachedPage);
    }
    const foreground = cachedPage
      ? Promise.resolve(cachedPage)
      : (pending.get(pageId) || requestPages([pageId])).then((pages) => pages.get(pageId));

    foreground.then((page) => {
      if (!active) return;
      if (!page) throw new Error("Requested page is missing");
      setLoaded(page);
      setFailedPageId(null);
    }).catch(() => {
      if (active) setFailedPageId(pageId);
    });

    return () => { active = false; };
  }, [pageId, attempt, requestPages]);

  const content = loaded?.page_id === pageId ? loaded : null;

  // Wait until the target has rendered before requesting neighboring pages.
  useEffect(() => {
    if (!content) return;
    const ids = [previousId, nextId].filter(
      (id) => id != null && !cache.current.has(id) && !inFlight.current.has(id)
    );
    if (ids.length) requestPages(ids).catch(() => {});
  }, [content, previousId, nextId, requestPages]);

  return {
    content: content || cache.current.get(pageId),
    pageError: failedPageId === pageId,
    retryPage: () => {
      setFailedPageId(null);
      setAttempt((value) => value + 1);
    },
  };
}
