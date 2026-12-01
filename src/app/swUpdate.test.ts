import { createMemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deferReload } from './swUpdate'

function setup() {
  const router = createMemoryRouter([{ path: '/' }, { path: '/tools/:slug' }], {
    initialEntries: ['/tools/alpha'],
  })
  const reload = vi.fn()
  const onNeedReload = deferReload(router, reload)
  return { router, reload, onNeedReload }
}

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('deferReload', () => {
  afterEach(() => vi.restoreAllMocks())

  it('does not reload until an update needs it', async () => {
    const { router, reload } = setup()
    await router.navigate('/tools/beta')
    setVisibility('hidden')
    expect(reload).not.toHaveBeenCalled()
  })

  it('waits while the page stays open and visible', () => {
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

  it('reloads when the page is hidden', () => {
    const { reload, onNeedReload } = setup()
    onNeedReload()
    setVisibility('hidden')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads right away if the page is already hidden', () => {
    const { reload, onNeedReload } = setup()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    onNeedReload()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads only once however many signals and moments follow', async () => {
    const { router, reload, onNeedReload } = setup()
    onNeedReload()
    onNeedReload()
    setVisibility('hidden')
    await router.navigate('/tools/beta')
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
