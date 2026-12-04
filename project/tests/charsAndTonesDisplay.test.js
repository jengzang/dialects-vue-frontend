import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import appI18n, { loadLocaleMessages } from '../src/i18n'
import CharsAndTones from '../src/main/components/result/CharsAndTones.vue'

vi.mock('@/api', () => ({ getLocationDetail: vi.fn() }))
vi.mock('@/main/components/geo/popups/LocationDetailPopup.vue', () => ({
  default: { render: () => null },
}))

let app

function mountResults(rows, toneTable, mode, i18n = createI18n({ legacy: false, locale: 'zh-Hant' })) {
  const host = document.createElement('div')
  const selectedToneType = ref(mode)
  const data = rows.map(([location, 音节, reading]) => ({ char: '媽', location, 音节, ...reading }))
  app = createApp({
    render: () => h(CharsAndTones, {
      mode: 'tab1',
      data,
      tone_for_chars: toneTable,
      selectedToneType: selectedToneType.value,
    }),
  })
  app.use(i18n)
  app.mount(host)

  const syllableElements = () => Array.from(host.querySelectorAll('.pronunciation'))
  return {
    host,
    selectedToneType,
    syllableElements,
    syllables: () => syllableElements().map(el => el.textContent.trim()),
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

  it.each([
    ['zh-Hant', ['調值', '調類', '調號'], ['文讀', '白讀']],
    ['zh-CN', ['调值', '调类', '调号'], ['文读', '白读']],
    ['en', ['Tone Value', 'Tone Category', 'Tone Number'], ['Literary', 'Colloquial']],
  ])('localizes the tone options and reading tooltips in %s', async (locale, options, labels) => {
    await loadLocaleMessages(locale)
    const i18n = createI18n({
      legacy: false,
      locale,
      messages: { [locale]: appI18n.global.getLocaleMessage(locale) },
    })
    expect(['value', 'category', 'number'].map(key => i18n.global.t(`result.toneType.${key}`))).toEqual(options)

    // search_chars returns these two readings for 讀 in 福州.
    const result = mountResults([
      ['福州', ['tʰuʔ4', 'tʰøyʔ4'], { char: '讀', type: ['文讀', '白讀'], notes: ['_', '_'] }],
    ], [{ 簡稱: '福州', 總數據: ['[8]4陽入'] }], '調值', i18n)
    expect(result.host.querySelector('.char').textContent.trim()).toBe('讀')

    for (const [mode, expected] of [
      ['調值', ['tʰuʔ4', 'tʰøyʔ4']],
      ['調類', ['tʰuʔ 陽入', 'tʰøyʔ 陽入']],
      ['調號', ['tʰuʔ8', 'tʰøyʔ8']],
    ]) {
      result.selectedToneType.value = mode
      await nextTick()
      expect(result.syllables()).toEqual(expected)

      const [literary, colloquial] = result.syllableElements()
      expect(literary.classList.contains('pronunciation--wendu')).toBe(true)
      expect(colloquial.classList.contains('pronunciation--baidu')).toBe(true)

      for (const [syllable, label] of [[literary, labels[0]], [colloquial, labels[1]]]) {
        syllable.dispatchEvent(new MouseEvent('mouseenter'))
        await nextTick()
        expect(document.body.querySelector('.global-tooltip-popup')?.textContent.trim()).toBe(label)
        syllable.dispatchEvent(new MouseEvent('mouseleave'))
      }
    }
  })
})
