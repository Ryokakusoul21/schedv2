import { Component, type ReactNode } from 'react'

const httpErrors: Partial<Record<number, [title: string, explanation: string]>> = {
  400: ['Bad Request', 'The server could not process the request.'],
  401: ['Unauthorized', 'Sign in again to access this resource.'],
  403: ['Forbidden', 'You don’t have permission to access this resource.'],
  404: ['Not Found', 'The server could not find a resource this page needs.'],
  408: ['Request Timeout', 'The server did not receive the request in time.'],
  410: ['Gone', 'The requested resource is no longer available.'],
  429: ['Too Many Requests', 'Wait a moment before trying again.'],
  500: ['Internal Server Error', 'The server encountered an error while loading this page.'],
  502: ['Bad Gateway', 'The server received an invalid response from another service.'],
  503: ['Service Unavailable', 'The server is temporarily unavailable. Try again in a moment.'],
  504: ['Gateway Timeout', 'The server waited too long for another service to respond.'],
}

function describeError(error: unknown): [title: string, explanation: string] {
  const message = error instanceof Error ? error.message : ''
  const moduleFailure = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css/i.test(message)
  let status = typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined

  if (moduleFailure) {
    // When a rejected import gives us a resource URL, its timing entry may expose the response status.
    const resource = message.match(/(?:module:|preload CSS for)\s+(\S+)/i)?.[1]
    if (resource) {
      const url = resource.startsWith('/') ? window.location.origin + resource : resource
      const entries = performance.getEntriesByName(url, 'resource') as PerformanceResourceTiming[]
      const entry = entries.filter(({ initiatorType }) => initiatorType === 'script' || initiatorType === 'link').at(-1)
      status ??= entry?.responseStatus
    }
  }

  if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 600) {
    const [title, explanation] = httpErrors[status] ?? ['Request Failed', 'The server returned an error while loading this page.']
    return [`HTTP ${status} ${title}`, explanation]
  }
  if (moduleFailure) {
    return navigator.onLine
      ? ['Page could not load', 'The browser could not load a file this page needs.']
      : ['No internet connection', 'Reconnect, then reload the page.']
  }
  return ['Application error', 'The page stopped unexpectedly.']
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failure: { error: unknown } | null }> {
  state = { failure: null as { error: unknown } | null }
  static getDerivedStateFromError(error: unknown) { return { failure: { error } } }

  render() {
    if (!this.state.failure) return this.props.children
    const [title, explanation] = describeError(this.state.failure.error)
    return (
      <div role="alert" className="mx-auto max-w-xl space-y-3 p-6">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-sm text-ink-soft">{explanation}</p>
        <button type="button" className="press min-h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white" onClick={() => window.location.reload()}>Reload</button>
      </div>
    )
  }
}
