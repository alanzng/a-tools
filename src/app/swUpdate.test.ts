import { createMemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deferReload } from './swUpdate'

const routers: Array<ReturnType<typeof createMemoryRouter>> = []

function setup() {
  const router = createMemoryRouter([{ path: '/' }, { path: '/tools/:slug' }], {
    initialEntries: ['/tools/alpha'],
  })
  routers.push(router)
  const reload = vi.fn()
  const onNeedReload = deferReload(router, reload)
  return { router, reload, onNeedReload }
}

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('deferReload', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    // Drops any subscription a test left waiting for a navigation that never came.
    for (const router of routers.splice(0)) router.dispose()
  })

  it('does not reload until an update needs it', async () => {
    const { router, reload } = setup()
    await router.navigate('/tools/beta')
    expect(reload).not.toHaveBeenCalled()
  })

  it('waits while the page stays open', () => {
    const { reload, onNeedReload } = setup()
    onNeedReload()
    setVisibility('visible')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads on the next in-app navigation, once the URL already names the target', async () => {
    const { router, reload, onNeedReload } = setup()
    onNeedReload()
    reload.mockImplementation(() => expect(router.state.location.pathname).toBe('/tools/beta'))
    await router.navigate('/tools/beta')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload when the page becomes hidden, so input is still there on return', () => {
    const { reload, onNeedReload } = setup()
    onNeedReload()
    setVisibility('hidden')
    setVisibility('visible')
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload right away if the page is already hidden', () => {
    const { reload, onNeedReload } = setup()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    onNeedReload()
    expect(reload).not.toHaveBeenCalled()
  })

  it('still reloads on navigation after the page was hidden and shown again', async () => {
    const { router, reload, onNeedReload } = setup()
    onNeedReload()
    setVisibility('hidden')
    setVisibility('visible')
    await router.navigate('/tools/beta')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads only once however many signals and navigations follow', async () => {
    const { router, reload, onNeedReload } = setup()
    onNeedReload()
    onNeedReload()
    await router.navigate('/tools/beta')
    await router.navigate('/')
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
