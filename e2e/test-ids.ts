/**
 * data-testid values shared by the demo and harness templates and the e2e page
 * objects. Plain constants with no Angular imports, so both sides can import them.
 */
export const TestIds = {
  harness: {
    viewer: 'harness-viewer',
  },
  demo: {
    viewer: 'demo-viewer',
    urlInput: 'demo-url-input',
    fileInput: 'demo-file-input',
    showAllToggle: 'demo-show-all-toggle',
    zoomIn: 'demo-zoom-in',
    zoomInput: 'demo-zoom-input',
    prevPage: 'demo-prev-page',
    nextPage: 'demo-next-page',
    pageInput: 'demo-page-input',
    pageCount: 'demo-page-count',
    searchInput: 'demo-search-input',
  },
} as const;
