import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import CharsAndTones from '../src/main/components/result/CharsAndTones.vue'

vi.mock('@/api', () => ({ getLocationDetail: vi.fn() }))
vi.mock('@/main/components/geo/popups/LocationDetailPopup.vue', () => ({
  default: { render: () => null },
}))

let app

function mountResults(rows, toneTable, mode) {
  const host = document.createElement('div')
  const selectedToneType = ref(mode)
  const data = rows.map(([location, 音节]) => ({ char: '媽', location, 音节 }))
  app = createApp({
    render: () => h(CharsAndTones, {
      mode: 'tab1',
      data,
      tone_for_chars: toneTable,
      selectedToneType: selectedToneType.value,
    }),
  })
  app.use(createI18n({ legacy: false, locale: 'zh-Hant' }))
  app.mount(host)

  return {
    selectedToneType,
    syllables: () => Array.from(host.querySelectorAll('.pronunciation'), el => el.textContent.trim()),
    failures: () => host.querySelectorAll('.conversion-failed').length,
  }
}

afterEach(() => app?.unmount())

describe('character search tone display', () => {
  const toneTable = [
    { 簡稱: '甲', 總數據: ['[1]55陰平', '[7a]5上陰入,[8]5上陰入', '[7a]5上陰入', '[3]2陽上', '[10]0'] },
    { 簡稱: '乙', 總數據: ['[2]55陽平', '[4]55陽去'] },
  ]

  it('shows the original syllables without marking conversion failures in tone value mode', () => {
    const rows = [['甲', ['ma55', 'ma1', 'map5*', 'ma55(?)']]]
    const result = mountResults(rows, toneTable, '調值')

    expect(result.syllables()).toEqual(rows[0][1])
    expect(result.failures()).toBe(0)
  })

  it('looks up tone values by location and deduplicates the selected categories', () => {
    const result = mountResults([
      ['甲', ['ma55', 'map5*', 'ma2', 'ma1', 'ma0', 'ma7a']],
      ['乙', ['ma55']],
      ['丙', ['ma55']],
    ], toneTable, '調類')

    expect(result.syllables()).toEqual([
      'ma 陰平', 'map 上陰入*', 'ma 陽上', 'ma1', 'ma0', 'ma7a', 'ma 陽平 / ma 陽去', 'ma55',
    ])
  })

  it('lists unique tone numbers with their letters and preserves markers when switching modes', async () => {
    const result = mountResults([['甲', ['ma55(?)', 'map5*', 'ma99']]], toneTable)
    expect(result.syllables()).toEqual(['ma55(?)', 'map5*', 'ma99'])

    result.selectedToneType.value = '調號'
    await nextTick()

    expect(result.syllables()).toEqual(['ma1(?)', 'map7a* / map8*', 'ma99'])
    expect(result.failures()).toBe(1)
  })
})
