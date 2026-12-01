/** The part of a data router this module needs. */
interface RouterLike {
  state: { location: unknown }
  subscribe(listener: (state: { location: unknown }) => void): () => void
}

/**
 * Builds the `onNeedReload` handler for `registerSW`.
 *
 * A new service worker has taken over and purged the old build's chunks, so this page must reload, but
 * reloading now would wipe whatever the user typed into a tool. The reload waits for the next in-app
 * navigation: the router has already put the target URL in the address bar, so reloading loads the target
 * page fresh and loses nothing. Hiding the page is not a trigger, since the person expects their input to
 * still be there when they come back.
 */
export function deferReload(router: RouterLike, reload: () => void = () => window.location.reload()): () => void {
  let pending = false
  return () => {
    if (pending) return
    pending = true
    const location = router.state.location
    const unsubscribe = router.subscribe((state) => {
      if (state.location === location) return
      unsubscribe()
      reload()
    })
  }
}
