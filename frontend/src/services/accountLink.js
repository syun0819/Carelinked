const linkRoutes = ['/my-list/verify-email', '/my-list/reset-password']
const { pathname, search, hash } = window.location
const linkPath = linkRoutes.includes(pathname) && hash.startsWith('#token=') ? pathname : null
let token = linkPath ? new URLSearchParams(hash.slice(1)).get('token') : null

if (linkPath) {
  // Remove the token before router startup and telemetry collect the current URL.
  window.history.replaceState(window.history.state, '', `${pathname}${search}`)
}

export function accountLinkToken(path) {
  return path === linkPath ? token : null
}

export function clearAccountLink() {
  token = null
}
