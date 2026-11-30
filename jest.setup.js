import '@testing-library/jest-dom'

if (typeof window.URL.createObjectURL !== 'function') {
  window.URL.createObjectURL = jest.fn(() => 'blob:mock-url')
}
if (typeof window.URL.revokeObjectURL !== 'function') {
  window.URL.revokeObjectURL = jest.fn()
}

if (typeof window.ResizeObserver !== 'function') {
  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

if (typeof window.IntersectionObserver !== 'function') {
  window.IntersectionObserver = class IntersectionObserver {
    constructor() {}
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return [] }
  }
}
