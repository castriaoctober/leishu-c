import { act, renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { resolveInitialPage, usePageContents } from "./BookReaderPages";

jest.mock("axios", () => ({ get: jest.fn() }));

const pages = [
  { page_id: 11, title_id: 5, page_number: 1, page_type: "A" },
  { page_id: 12, title_id: 5, page_number: 1, page_type: "B" },
  { page_id: 13, title_id: 6, page_number: 2, page_type: "A" },
  { page_id: 14, title_id: 6, page_number: 2, page_type: "B" },
];

function respond(pageIds) {
  return { data: pages.filter(({ page_id }) => pageIds.includes(page_id)) };
}

beforeEach(() => { axios.get.mockReset(); });

test("resolves a paragraph, explicit page, or saved progress in that order", () => {
  expect(resolveInitialPage(pages, { full_text_id: 23, page_id: 11 }, 12, 14)).toBe(1);
  expect(resolveInitialPage(pages, { page_id: 13 }, null, 14)).toBe(2);
  expect(resolveInitialPage(pages, { title_id: 5, page_number: 1, page_type: "B" }, null, 14)).toBe(1);
  expect(resolveInitialPage(pages, null, null, "14")).toBe(3);
  expect(resolveInitialPage(pages, null, null, "99")).toBe(0);
});

test("loads the target first, then reuses one neighboring request during a page turn", async () => {
  let finishTarget;
  let finishPrefetch;
  axios.get
    .mockImplementationOnce(() => new Promise((resolve) => { finishTarget = resolve; }))
    .mockImplementationOnce(() => new Promise((resolve) => { finishPrefetch = resolve; }))
    .mockResolvedValue(respond([14]));

  const { result, rerender } = renderHook(
    ({ index }) => usePageContents(565, pages, index),
    { initialProps: { index: 1 } },
  );
  expect(axios.get).toHaveBeenCalledTimes(1);
  expect(axios.get.mock.calls[0][1].params.page_ids).toBe("12");

  await act(async () => finishTarget(respond([12])));
  expect(result.current.content.page_id).toBe(12);
  expect(axios.get.mock.calls[1][1].params.page_ids).toBe("11,13");

  rerender({ index: 2 });
  expect(axios.get).toHaveBeenCalledTimes(2);
  expect(result.current.content).toBeUndefined();

  await act(async () => finishPrefetch(respond([11, 13])));
  expect(result.current.content.page_id).toBe(13);
  expect(axios.get.mock.calls[2][1].params.page_ids).toBe("14");
});

test("ignores a slow former page and retries a failed current page", async () => {
  let finishOldPage;
  axios.get
    .mockImplementationOnce(() => new Promise((resolve) => { finishOldPage = resolve; }))
    .mockRejectedValueOnce(new Error("request failed"))
    .mockResolvedValueOnce(respond([14]))
    .mockResolvedValue(respond([13]));

  const { result, rerender, unmount } = renderHook(
    ({ index }) => usePageContents(565, pages, index),
    { initialProps: { index: 0 } },
  );
  rerender({ index: 3 });
  await waitFor(() => expect(result.current.pageError).toBe(true));

  await act(async () => finishOldPage(respond([11])));
  expect(result.current.content).toBeUndefined();

  await act(async () => result.current.retryPage());
  expect(result.current.content.page_id).toBe(14);
  expect(result.current.pageError).toBe(false);

  const signal = axios.get.mock.calls[0][1].signal;
  unmount();
  expect(signal.aborted).toBe(true);
});
