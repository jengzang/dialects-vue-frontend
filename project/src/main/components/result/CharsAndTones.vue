<template>
  <div class="chartonepage" >
    <div
      v-if="mode === 'tab1'"
      ref="contentSearchRef"
      class="content-search"
      @scroll="updateActiveCharNav"
    >
      <template v-for="(item, index) in processedData" :key="index">
        <div
          v-if="shouldShowChar(index)"
          class="char"
          :data-char-nav-id="getCharNavId(index)"
        >
          {{ item.char }}
        </div>

        <div v-if="shouldShowPositions(index)" class="positions">
          <p v-for="(pos, pIdx) in item.positions" :key="pIdx">{{ pos }}</p>
        </div>


          <div class="info-container" v-if="item.音节 && item.音节.length > 0">
            <div class="location pill-btn" @click.stop="handleLocationClick(item.location)">{{ item.location }}</div>

            <div class="syllables-grid">
              <div
                  v-for="(syl, sIdx) in item.音节"
                  :key="sIdx"
                  class="syllable-unit"
              >
                <span
                  :class="[
                    getReadingClass(getSearchCharReadingType(item, sIdx), 'pronunciation'),
                    { 'conversion-failed': isConversionFailed(syl, item.location) }
                  ]"
                  @mouseenter="handleSyllableMouseEnter($event, item, sIdx, syl)"
                  @mouseleave="handleSyllableMouseLeave"
                >
                  {{ getDisplaySyllable(syl, item.location) }}
                </span>

                <span v-if="shouldShowNote(item.notes, sIdx)" class="annotation">
                {{ item.notes[sIdx] }}
              </span>
              </div>
            </div>

        </div>

        <div v-else-if="shouldShowChar(index) && !hasAnyDataForChar(index)" class="no-data-warning">
          {{ t('result.charsAndTones.noCharData') }}
        </div>
      </template>
    </div>

    <table v-if="mode === 'tab4'" class="table-tones">
        <thead>
        <tr>
          <th v-for="(header, idx) in toneHeaders" :key="idx"
              :style="idx > 0 ? { backgroundColor: colorArray[idx - 1].hex } : {}">
            {{ header }}
          </th>
        </tr>
        </thead>
        <tbody>
        <tr v-for="(row, rIdx) in processedData" :key="rIdx">
          <td class="location-tones">
            <button type="button" class="location-tones-btn pill-btn" @click.stop="handleLocationClick(row['簡稱'])">
              {{ row['簡稱'] }}
            </button>
          </td>
          <td v-for="(toneVal, tIdx) in getToneValues(row.tones)" :key="tIdx"
              class="tones-cell-tones"
              :style="getToneStyle(toneVal, tIdx)">
            {{ formatToneText(toneVal) }}
          </td>
        </tr>
        </tbody>
    </table>

    <Teleport to="body">
      <nav
        v-if="props.showCharNav"
        class="char-nav-teleport"
        :aria-label="t('result.charsAndTones.charNav.title')"
      >
        <template v-if="charNavItems.length > 1">
          <button
            v-for="nav in charNavItems"
            :key="nav.id"
            type="button"
            class="char-nav-node"
            :class="{ active: activeCharNavId === nav.id }"
            :title="t('result.charsAndTones.charNav.jumpToChar', { char: nav.char })"
            :aria-label="t('result.charsAndTones.charNav.jumpToChar', { char: nav.char })"
            :aria-current="activeCharNavId === nav.id ? 'true' : undefined"
            @click="jumpToChar(nav.id)"
          >
            <span class="char-nav-char">{{ nav.char }}</span>
          </button>
          <div class="char-nav-divider"></div>
        </template>

        <button
          type="button"
          class="char-nav-action pill-btn"
          @click="handleCopy"
        >
          {{ t('result.charsAndTones.export.copy') }}
        </button>
        <button
          type="button"
          class="char-nav-action pill-btn"
          @click="handleExport"
        >
          {{ t('result.charsAndTones.export.export') }}
        </button>
      </nav>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="readingTooltip.visible"
        v-native-back="() => readingTooltip.visible = false"
        class="global-tooltip-popup"
        :style="{ top: readingTooltip.top + 'px', left: readingTooltip.left + 'px' }"
      >
        {{ readingTooltip.content }}
      </div>
    </Teleport>

    <LocationDetailPopup
      :visible="locationPopup.visible"
      :location-name="locationPopup.locationName"
      :data="locationPopup.data"
      :loading="locationPopup.loading"
      @close="locationPopup.visible = false"
    />

  </div>
</template>

<script setup>
import { vNativeBack } from '@/platform/backRegistry.js'
import { computed, nextTick, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { getReadingClass, getSearchCharReadingType } from '@/main/utils/query/ResultTable.js';
import { READING_COLORS } from '@/main/config/colors/readingColors.js';
import { getLocationDetail } from '@/api';
import LocationDetailPopup from '@/main/components/geo/popups/LocationDetailPopup.vue';
import { showSuccess, showError } from '@/utils/ui/message.js';
import { copyText, downloadText, toCsv, toTsv } from '@/main/utils/export/resultExport.js';

const props = defineProps({
  data: {
    type: Array,
    required: true,
    default: () => []
  },
  mode: {
    type: String,
    required: true // 'tab1' or 'tab4'
  },
  tone_for_chars:{
    type: Array,
    required:false,
    default: () => []
  },
  selectedToneType: {
    type: String,
    default: '調值'
  },
  showCharNav: {
  type: Boolean,
  default: false
}
});

const { t } = useI18n();

// ================= 通用數據處理 =================
const processedData = computed(() => {
  return props.data || [];
});

// ================= TAB 1 漢字導航 =================
const contentSearchRef = ref(null);
const activeCharNavId = ref('');
let removePageScrollListeners = null;

const getCharNavId = (index) => `char-nav-${index}`;

const charNavItems = computed(() => {
  const result = [];
  const seen = new Set();

  processedData.value.forEach((item, index) => {
    if (!item?.char || seen.has(item.char)) return;

    seen.add(item.char);
    result.push({
      id: getCharNavId(index),
      char: item.char,
      index
    });
  });

  return result;
});

const updateActiveCharNav = () => {
  const container = contentSearchRef.value;

  if (!container || charNavItems.value.length === 0) {
    activeCharNavId.value = '';
    return;
  }

  const isInnerScrollable = container.scrollHeight > container.clientHeight + 1;
  const activationTop = isInnerScrollable ? container.getBoundingClientRect().top + 36 : 96;
  let currentId = charNavItems.value[0].id;

  charNavItems.value.forEach((nav) => {
    const target = container.querySelector(`[data-char-nav-id="${nav.id}"]`);
    if (!target) return;

    if (target.getBoundingClientRect().top <= activationTop) {
      currentId = nav.id;
    }
  });

  activeCharNavId.value = currentId;
};

const jumpToChar = async (id) => {
  await nextTick();

  const container = contentSearchRef.value;
  const target = container?.querySelector(`[data-char-nav-id="${id}"]`);

  if (!container || !target) return;

  const containerRect = container.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();

  if (container.scrollHeight > container.clientHeight + 1) {
    container.scrollTo({
      top: container.scrollTop + targetRect.top - containerRect.top - 12,
      behavior: 'smooth'
    });
  } else {
    target.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  activeCharNavId.value = id;
};

watch(
  () => [props.mode, charNavItems.value.length],
  () => {
    nextTick(() => updateActiveCharNav());
  }
);

// ================= TAB 1 邏輯 =================
const shouldShowChar = (index) => {
  if (index === 0) return true;
  return processedData.value[index].char !== processedData.value[index - 1].char;
};

const shouldShowPositions = (index) => {
  const curr = processedData.value[index];
  if (!curr.音节 || curr.音节.length === 0) {
    return false;
  }
  if (index === 0) return true;
  const prev = processedData.value[index - 1];
  if (curr.char !== prev.char) return true;
  return JSON.stringify(curr.positions) !== JSON.stringify(prev.positions);
};

// 檢查某個字符在所有地點中是否有任何數據
const hasAnyDataForChar = (index) => {
  const currentChar = processedData.value[index].char;
  // 遍歷所有數據，查找是否有任何地點有該字的音節數據
  return processedData.value.some(item =>
    item.char === currentChar && item.音节 && item.音节.length > 0
  );
};

// 🌟 新增：檢查單個音節是否有對應的註釋
const shouldShowNote = (notesArray, index) => {
  // 1. notes 必須是數組
  // 2. 該 index 必須有值
  // 3. 值不能是 "_" (後端用下劃線表示無數據)
  // 4. 值不能是空字符串
  if (!Array.isArray(notesArray) || !notesArray[index]) return false;
  const note = notesArray[index];
  return note !== "_" && note.trim() !== "";
};
// 按地點和調值索引目前顯示模式的候選。
const toneMap = computed(() => {
  const map = new Map();
  const showCategory = props.selectedToneType === '調類';

  for (const cityData of props.tone_for_chars || []) {
    const location = cityData['簡稱'];
    const cityMap = map.get(location) ?? new Map();
    map.set(location, cityMap);

    for (const entry of cityData['總數據'] || []) {
      if (!entry) continue;

      for (const part of entry.split(/[，,]/)) {
        const match = part.trim().match(/^\[([0-9a-zA-Z]+)\]`?(\d+(?:[/-]\d+)*)(.*)$/);
        if (!match) continue;

        const [, number, value, category] = match;
        const candidate = showCategory ? category.trim() : number;
        if (!candidate) continue;

        const candidates = cityMap.get(value) ?? new Set();
        candidates.add(candidate);
        cityMap.set(value, candidates);
      }
    }
  }

  return map;
});

const shouldConvertTone = computed(() => ['調類', '調號'].includes(props.selectedToneType));

const getSyllableTone = (syllable, location) => {
  const match = syllable.match(/^(.*?)(\d+(?:[/-]\d+)*)((?:\s|[*?＊？]|\([^()]*\)|（[^（）]*）|\[[^\]]*\])*)$/);
  if (!match) return;

  const [, base, value, marker] = match;
  const candidates = toneMap.value.get(location)?.get(value);
  if (candidates) return { base, marker, candidates };
};

const getDisplaySyllable = (syllable, location) => {
  if (!shouldConvertTone.value || !syllable) return syllable;

  const tone = getSyllableTone(syllable, location);
  if (!tone) return syllable;

  const { base, marker, candidates } = tone;
  const separator = props.selectedToneType === '調類' ? ' ' : '';
  return Array.from(candidates, candidate => `${base}${separator}${candidate}${marker}`).join(' / ');
};

const isConversionFailed = (syllable, location) =>
  shouldConvertTone.value && !!syllable && !getSyllableTone(syllable, location);

const getReadingTypeLabel = (type) => {
  if (type === 'wendu') return t('result.resultList.readingLegend.items.wendu');
  if (type === 'baidu') return t('result.resultList.readingLegend.items.baidu');
  return '';
};

const getSyllableHoverTitle = (item, index, syllable) => {
  const messages = [];
  const readingLabel = getReadingTypeLabel(getSearchCharReadingType(item, index));

  if (readingLabel) {
    messages.push(readingLabel);
  }

  if (isConversionFailed(syllable, item?.location)) {
    messages.push(t('result.charsAndTones.tooltip.conversionFailed'));
  }

  return messages.join(' | ');
};

const readingTooltip = ref({
  visible: false,
  content: '',
  top: 0,
  left: 0
});

const handleSyllableMouseEnter = (event, item, index, syllable) => {
  const content = getSyllableHoverTitle(item, index, syllable);
  if (!content) return;

  const rect = event.target.getBoundingClientRect();
  readingTooltip.value = {
    visible: true,
    content,
    top: rect.top - 10,
    left: rect.left + (rect.width / 2)
  };
};

const handleSyllableMouseLeave = () => {
  readingTooltip.value.visible = false;
};
// 舊的 getNotesTitle 和 hasNotes 函數已刪除，因為不再需要 tooltip

// ================= TAB 4: 查調邏輯 =================
const toneHeaders = computed(() => [
  t('result.charsAndTones.toneHeaders.location'),
  t('result.charsAndTones.toneHeaders.yinPing'),
  t('result.charsAndTones.toneHeaders.yangPing'),
  t('result.charsAndTones.toneHeaders.yinShang'),
  t('result.charsAndTones.toneHeaders.yangShang'),
  t('result.charsAndTones.toneHeaders.yinQu'),
  t('result.charsAndTones.toneHeaders.yangQu'),
  t('result.charsAndTones.toneHeaders.yinRu'),
  t('result.charsAndTones.toneHeaders.yangRu'),
  t('result.charsAndTones.toneHeaders.otherTone'),
  t('result.charsAndTones.toneHeaders.neutralTone')
]);

const noToneValue = computed(() => t('result.charsAndTones.noToneValue'));

const colorArray = [
  { name: "Orange", hex: "#f58231" },
  { name: "Yellow", hex: "#ffe119" },
  { name: "Green", hex: "#3cb44b" },
  { name: "Cyan", hex: "#42d4f4" },
  { name: "Blue", hex: "#CCFFFF" },
  { name: "Magenta", hex: "#9999FF" },
  { name: "Pink", hex: "#fabed4" },
  { name: "Beige", hex: "#fffac8" },
  { name: "Mint", hex: "var(--color-success)" },
  { name: "Lavender", hex: "#dcbfff" }
];

// 從 tones 數組提取 T1-T10 的值
const getToneValues = (tones) => {
  // tones 是一個數組 [{'T1': val}, {'T2': val}...]
  // 我們需要按順序提取值
  const keys = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10'];
  return keys.map(k => {
    const found = tones.find(t => Object.keys(t)[0] === k);
    return found ? found[k] : noToneValue.value;
  });
};

// 獲取單元格樣式 (背景色、斜線等)
const getToneStyle = (val, colIndex) => {
  if (!val || val === noToneValue.value) {
    return {
      backgroundColor: 'transparent',
      border: '1px solid #000',
      backgroundImage: 'linear-gradient(45deg, transparent 49%, #000 50%, transparent 51%)',
      backgroundSize: '15px 15px'
    };
  }

  let bgHex = colorArray[colIndex].hex;

  // 邏輯移植：如果以 T 開頭 (如 T1)，使用對應列的顏色
  if (val.startsWith("T")) {
    const targetIndex = parseInt(val.substring(1)) - 1;
    if (colorArray[targetIndex]) {
      bgHex = colorArray[targetIndex].hex;
    }
  }

  const style = { backgroundColor: bgHex };

  // 邏輯移植：數字開頭加粗
  if (/^\d/.test(val)) {
    style.fontFamily = 'Courier New, sans-serif';
    style.fontWeight = 'bold';
  }
  // 邏輯移植：` 開頭特殊字體
  else if (/^`/.test(val)) {
    style.fontFamily = 'Times New Roman, sans-serif';
  }

  return style;
};

// 格式化文字 (去除 ` 符號)
const formatToneText = (val) => {
  if (!val || val === noToneValue.value) return '';
  if (val.startsWith("`")) return val.replace(/`/g, '');
  return val;
};

// ================= 地名詳情彈窗邏輯 =================
const locationPopup = ref({
  visible: false,
  locationName: '',
  data: null,
  loading: false
});

const handleLocationClick = async (locationName) => {
  if (!locationName) return;

  locationPopup.value.visible = true;
  locationPopup.value.locationName = locationName;
  locationPopup.value.loading = true;
  locationPopup.value.data = null;

  try {
    const response = await getLocationDetail(locationName);
    locationPopup.value.data = response;
  } catch (error) {
    console.error('查詢地名數據失敗:', error);
  } finally {
    locationPopup.value.loading = false;
  }
};

// ================= 複製/導出 =================
const TAB1_HEADERS = ['字', '地點', '讀音', '注'];

const buildTab1Rows = () => {
  return processedData.value
    .filter(item => item.音节 && item.音节.length > 0)
    .map(item => {
      const syllables = item.音节.map(syl => getDisplaySyllable(syl, item.location)).join(' ');
      const notes = (item.notes || [])
        .map(n => (n && n !== '_' ? n : ''))
        .filter(n => n.trim())
        .join(' ');
      return [item.char, item.location, syllables, notes];
    });
};

const buildTab4Rows = () => {
  return processedData.value.map(item => {
    const values = getToneValues(item.tones).map(formatToneText);
    return [item['簡稱'], ...values];
  });
};

const buildExportData = () => {
  if (props.mode === 'tab4') {
    return { headers: toneHeaders.value, rows: buildTab4Rows() };
  }
  return { headers: TAB1_HEADERS, rows: buildTab1Rows() };
};

const handleCopy = async () => {
  const { headers, rows } = buildExportData();
  const ok = await copyText(toTsv([headers, ...rows]));
  if (ok) {
    showSuccess(t('result.charsAndTones.export.copied'));
  } else {
    showError(t('result.charsAndTones.export.copyFailed'));
  }
};

const handleExport = async () => {
  const { headers, rows } = buildExportData();
  const fileName = props.mode === 'tab4'
    ? `查調結果_${Date.now()}.csv`
    : `查字結果_${Date.now()}.csv`;
  await downloadText(toCsv([headers, ...rows]), fileName);
  showSuccess(t('result.charsAndTones.export.exported'));
};

const removePageScrollObserver = () => {
  if (removePageScrollListeners) {
    removePageScrollListeners();
    removePageScrollListeners = null;
  }
};

const attachPageScrollObserver = () => {
  removePageScrollObserver();
  window.addEventListener('scroll', updateActiveCharNav, { passive: true });
  window.addEventListener('resize', updateActiveCharNav, { passive: true });
  removePageScrollListeners = () => {
    window.removeEventListener('scroll', updateActiveCharNav);
    window.removeEventListener('resize', updateActiveCharNav);
  };
  updateActiveCharNav();
};

onMounted(() => {
  nextTick(() => attachPageScrollObserver());
});

onActivated(() => {
  nextTick(() => attachPageScrollObserver());
});

onDeactivated(() => {
  removePageScrollObserver();
});

onUnmounted(() => {
  removePageScrollObserver();
});

</script>

<style scoped lang="scss">
@use '@/styles/global/mixins' as *;

.chartonepage {
  display: flex;
  min-width: 60dvw;
  max-width: 85dvw;
  margin: 0 auto;
  padding: 8px;
  overflow-x: auto;
  font-size: var(--font-size-18);
  background: var(--glass-05);
  border: 2px solid var(--glass-10);
  border-radius: var(--radius-md);
  box-shadow: 0 8px 24px var(--bg-hover);
  backdrop-filter: blur(8px);
}

$primary-blue: var(--color-primary);
$deep-blue: var(--text-deep);
$text-black: var(--text-primary);
$text-gray: var(--text-tertiary);
$transition-fast: 0.2s;
$glass-blur: 8px;

.content-search {
  position: relative;
  flex-grow: 1;
  padding: 20px;
  border-radius: var(--radius-md);
  scroll-behavior: smooth;
}

.char {
  margin-top: 15px;
  margin-bottom: 1px;
  font-size: var(--font-size-28);
  font-weight: bold;
  text-align: center;
  scroll-margin-top: 12px;
}

.reading-char {
  color: inherit;

  &--wendu {
    color: v-bind('READING_COLORS.wendu');
  }

  &--baidu {
    color: v-bind('READING_COLORS.baidu');
  }
}

/*
 * 该元素通过 Teleport 挂载到 body，
 * 因此必须保持为顶层选择器。
 */
.global-tooltip-popup {
  position: fixed;
  z-index: 10001;
  max-width: 200px;
  padding: 5px 10px;
  color: var(--text-white);
  font-size: var(--font-size-12);
  pointer-events: none;
  background-color: rgba(0, 0, 0, 0.8);
  border-radius: var(--radius-xs);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  transform: translate(-50%, -100%);
  animation: fadeInCentered $transition-fast ease-out;
}

@keyframes fadeInCentered {
  from {
    opacity: 0;
    transform: translate(-50%, -90%);
  }

  to {
    opacity: 1;
    transform: translate(-50%, -100%);
  }
}

/*
 * 该元素通过 Teleport 挂载到 body，
 * 因此不能嵌套在 .chartonepage 中。
 */
.char-nav-teleport {
  position: fixed;
  top: calc(50% + 32px);
  right: 18px;
  z-index: 9998;
  @include flex-col;
  gap: 8px;
  align-items: center;
  padding: 10px 7px;
  background: var(--surface-glass-floating);
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-pill);
  box-shadow:
    inset 0 0 1px var(--glass-50),
    0 8px 24px rgba(0, 0, 0, 0.12);
  transform: translateY(-50%);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);

  @media (max-aspect-ratio: 1/1) {
    right: 10px;
    gap: 6px;
    padding: 8px 6px;
  }
}

.char-nav-node {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  color: var(--text-slate);
  cursor: pointer;
  background: var(--glass-60);
  border: 0;
  border-radius: var(--radius-pill);
  transition:
    transform 0.18s ease,
    color 0.18s ease,
    background 0.18s ease,
    box-shadow 0.18s ease;

  &:hover {
    color: $deep-blue;
    background: var(--glass-90);
    box-shadow: 0 4px 12px rgba(0, 56, 161, 0.12);
    transform: translateX(-2px) scale(1.06);
  }

  &.active {
    color: $deep-blue;
    background: rgba(0, 56, 161, 0.12);
    box-shadow:
      inset 0 0 0 1px rgba(0, 56, 161, 0.24),
      0 4px 14px rgba(0, 56, 161, 0.16);
  }

  @media (max-aspect-ratio: 1/1) {
    width: 29px;
    height: 29px;
  }
}

.char-nav-char {
  font-size: var(--font-size-18);
  font-weight: 700;
  line-height: 1;

  @media (max-aspect-ratio: 1/1) {
    font-size: var(--font-size-16);
  }
}

.char-nav-divider {
  width: 20px;
  height: 1px;
  margin: 2px 0;
  background: var(--border-glass);
}

.char-nav-action {
  min-width: 32px;
  padding: 4px 8px;
  font-size: var(--font-size-12);
  white-space: nowrap;
}

.info-container {
  @include flex-center;
  padding: 8px 5px;
}

.syllables-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 1px 16px;
  font-family: "Times New Roman", sans-serif;
}

.syllable-unit {
  display: inline-flex;
  flex-direction: row;
  gap: 4px;
  align-items: baseline;
  white-space: nowrap;
}

.pronunciation {
  color: $text-black;
  font-size: var(--font-size-18);
  font-weight: normal;

  &--wendu {
    color: v-bind('READING_COLORS.wendu');
  }

  &--baidu {
    color: v-bind('READING_COLORS.baidu');
  }
}

.conversion-failed {
  color: $text-gray;
  text-decoration: underline dashed;
  text-underline-offset: 3px;
  cursor: help;
}

.annotation {
  max-width: 400px;
  color: var(--text-muted);
  font-size: 0.85em;
  white-space: normal;
  word-break: break-word;

  @media (max-aspect-ratio: 1/1) {
    max-width: 200px;
  }
}

.separator {
  margin: 0 5px;
  color: var(--border-gray);
  font-weight: bold;
}

.positions {
  margin-bottom: 15px;
  color: gray;
  font-size: var(--font-size-13);
  text-align: center;

  p {
    margin: 2px 0;
  }
}

.location {
  display: inline-flex;
  margin-right: 15px;
  margin-bottom: 5px;
  padding: 4px 12px;
  font-size: var(--font-size-16);
  font-weight: 600;
  white-space: nowrap;
  text-decoration: none;
  --pill-btn-color: var(--color-primary);
  --pill-btn-hover-color: var(--color-primary-hover);
  --pill-btn-hover-border: var(--color-primary-hover);
}

.no-data-warning {
  margin: 10px 0;
  padding: 12px 20px;
  color: var(--color-error);
  font-size: var(--font-size-14);
  font-weight: 600;
  text-align: center;
  background: rgba(var(--color-error-light-rgb), 0.1);
  border: 1px solid rgba(var(--color-error-light-rgb), 0.3);
  border-radius: var(--radius-sm2);
}

.syllables {
  span {
    margin-right: 3px;
  }
}

.table-tones {
  width: 100%;
  margin-top: 20px;
  border-collapse: collapse;

  th,
  td {
    padding: 3px;
    overflow: hidden;
    font-size: var(--font-size-18);
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    border: 1px solid var(--border-light-gray);
  }

  th:first-child,
  td:first-child {
    position: sticky;
    left: 0;
    z-index: 10;
    background: var(--glass-80);
    background-clip: padding-box;
    border-right: 1px solid rgba(0, 0, 0, 0.1);
    box-shadow: 2px 0 5px rgba(0, 0, 0, 0.1);
    backdrop-filter: blur($glass-blur);
    -webkit-backdrop-filter: blur($glass-blur);
  }

  th:first-child {
    z-index: 20;
    background: var(--glass-90);
  }
}

.location-tones {
  width: 100px;
  @include text-truncate;

  .location-tones-btn {
    box-sizing: border-box;
    width: 100%;
    padding: 4px 8px;
    font-size: var(--font-size-16);
    --pill-btn-color: var(--color-primary);
    --pill-btn-hover-color: var(--color-primary-hover);
    --pill-btn-hover-border: var(--color-primary-hover);
  }
}

.tones-cell-tones {
  box-sizing: border-box;
  width: 60px;
  @include text-truncate;
  font-size: var(--font-size-18);
}

#loading-overlay {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 9999;
  @include flex-center;
  width: 100%;
  height: 100%;
  background: white;
  transition: opacity 0.3s ease;

  &.loading-hidden {
    pointer-events: none;
    opacity: 0;
  }
}

.bouncing-wrapper {
  @include flex-col;
  align-items: center;
}

.bouncing-loader {
  @include flex-center;
  margin-bottom: 16px;

  > div {
    width: 14px;
    height: 14px;
    margin: 4px;
    background: var(--text-slate-light);
    border-radius: var(--radius-full);
    box-shadow: 0 0 8px rgba(0, 0, 0, 0.05);
    animation: bouncing 0.6s infinite ease-in-out;

    &:nth-child(2) {
      animation-delay: 0.2s;
    }

    &:nth-child(3) {
      animation-delay: 0.4s;
    }
  }
}

@keyframes bouncing {
  0%,
  80%,
  100% {
    opacity: 0.5;
    transform: scale(0.7);
  }

  40% {
    opacity: 1;
    transform: scale(1);
  }
}

.loading-text {
  color: $text-gray;
  font-family: var(--font-sans);
  font-size: var(--font-size-16);
}

.multi {
  position: relative;
  display: inline-block;
  margin: 0 2px;
  padding: 2px;
  font-size: var(--font-size-16);
  text-decoration: none;
  cursor: pointer;
  transition: color $transition-fast ease;

  &:hover {
    color: var(--color-error);
  }

  &::after {
    position: absolute;
    bottom: 100%;
    left: 50%;
    z-index: 9999;
    padding: 5px 8px;
    color: var(--text-white);
    font-size: var(--font-size-12);
    font-style: normal;
    white-space: nowrap;
    visibility: hidden;
    content: attr(data-title);
    pointer-events: none;
    background-color: var(--text-dark);
    border-radius: var(--radius-xs);
    opacity: 0;
    transform: translateX(-50%);
    transition:
      opacity 0.3s ease,
      visibility 0.3s ease;
  }

  &:hover::after {
    visibility: visible;
    opacity: 1;
  }
}
</style>
