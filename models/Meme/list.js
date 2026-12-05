import common from '../../../../lib/common/common.js'

import { Config, Render } from '#components'
import { db, Utils } from '#models'

const collator = new Intl.Collator('zh-CN')

/**
 * 列表图按手机宽度渲染，再用 3 倍像素密度保证清晰，在 QQ 里文字大小接近聊天文字
 * puppeteer 与 shotium 渲染器都读取 viewport.deviceScaleFactor
 */
const listViewport = { width: 390, height: 844, deviceScaleFactor: 3 }

/**
 * 单张图最多容纳的条目数。整张列表（1170×32790、5.5MB）会被 QQ 拒收，
 * 按约 180 条一张分开渲染，每张约 1170×8000
 */
const PAGE_SIZE = 180

const SECTIONS = [
  { id: 'image', title: '只要图片' },
  { id: 'text', title: '只要文字' },
  { id: 'both', title: '图文都要' }
]

/**
 * 数据库 raw 查询下 JSON 字段可能是字符串，统一解析
 * @param {*} value
 * @returns {*}
 */
function parseJson (value) {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

/**
 * 去掉只有大小写不同的重复关键词，保留第一次出现的写法
 * @param {string[]} keywords
 * @returns {string[]}
 */
function dedupeKeywords (keywords) {
  const seen = new Set()
  return keywords.filter((keyword) => {
    const lower = keyword.toLowerCase()
    if (seen.has(lower)) return false
    seen.add(lower)
    return true
  })
}

/**
 * 全局禁用的表情 key 集合（未开启禁用表情列表时为空）
 * @returns {Promise<Set<string>>}
 */
async function getDisabledKeys () {
  if (!Config.access.blackListEnable) return new Set()
  const keys = await Promise.all(
    (Config.access.blackList || []).map(item => Utils.Tools.resolveMemeKey(String(item)))
  )
  return new Set(keys.filter(Boolean))
}

/**
 * 把列表数据按条目数均分成多页，跨页的分区在后一页标「续」，预设以整组为单位不拆开
 * @param {{sections: object[], presetGroups: object[], memeCount: number, presetCount: number}} data
 * @returns {object[]} 每页的 { sections, presetGroups, presetContinued }
 */
function paginate ({ sections, presetGroups, memeCount, presetCount }) {
  const total = memeCount + presetCount
  const perPage = Math.ceil(total / Math.max(1, Math.ceil(total / PAGE_SIZE)))

  const pages = []
  let page
  let size = 0
  const newPage = () => {
    page = { sections: [], presetGroups: [], presetContinued: false }
    pages.push(page)
    size = 0
  }
  newPage()

  for (const section of sections) {
    let rest = section.items
    let continued = false
    while (rest.length > 0) {
      if (size >= perPage) newPage()
      const items = rest.slice(0, perPage - size)
      page.sections.push({ title: section.title, total: section.items.length, continued, items })
      size += items.length
      rest = rest.slice(items.length)
      continued = true
    }
  }

  let presetStarted = false
  for (const group of presetGroups) {
    if (size > 0 && size + group.names.length > perPage) newPage()
    if (page.presetGroups.length === 0) page.presetContinued = presetStarted
    page.presetGroups.push(group)
    presetStarted = true
    size += group.names.length
  }

  return pages
}

/**
 * 分页渲染表情列表，多页时每页一个节点包成合并转发，只有一页时直接返回图片
 * @param {object} e - 消息事件
 * @param {object} data - buildMemeList 的返回值
 * @param {{title: string, summary?: string}} options
 * @returns {Promise<object>} 可直接交给 e.reply 的消息
 */
export async function renderMemeList (e, data, { title, summary }) {
  const pages = paginate(data)
  const images = []
  // 同一模板会写到同一个临时文件，必须逐页串行渲染
  for (const [ index, page ] of pages.entries()) {
    const img = await Render.render('list/index', {
      viewport: listViewport,
      title: pages.length > 1 ? `${title} · ${index + 1}/${pages.length}` : title,
      summary,
      presetCount: data.presetCount,
      ...page
    })
    if (!img) throw new Error(`第 ${index + 1} 页渲染失败`)
    images.push(...img)
  }
  return images.length > 1 ? await common.makeForwardMsg(e, images) : images
}

/**
 * 构建表情列表数据：按输入类型分区、区内按拼音排序，预设按所属表情分组
 * 序号在完整列表上连续编排（表情在前、预设在后），搜索结果沿用同一套序号
 * @param {string} [keyword] - 搜索词，为空时返回全部
 * @returns {Promise<{sections: object[], presetGroups: object[], memeCount: number, presetCount: number}>}
 */
export async function buildMemeList (keyword = '') {
  const [ memeRows, presetRows, disabledKeys ] = await Promise.all([
    db.meme.getAll(),
    db.preset.getAll(),
    getDisabledKeys()
  ])

  const query = keyword.trim().toLowerCase()
  const matches = (words) => !query || words.some(word => word.toLowerCase().includes(query))

  const memes = new Map()
  const sectionItems = Object.fromEntries(SECTIONS.map(section => [ section.id, [] ]))

  for (const row of memeRows) {
    // 全局禁用的表情发了也不会生成，直接不列出
    if (disabledKeys.has(row.key)) continue

    const keywords = (parseJson(row.keyWords) || []).map(String)
    const [ name, ...aliases ] = dedupeKeywords(keywords)
    if (!name) continue

    const params = parseJson(row.params) || {}
    const { min_texts = 0, min_images = 0, args_type = null } = params
    const item = {
      key: row.key,
      params,
      name,
      aliasText: aliases.join('·'),
      double: min_images >= 2,
      arg: args_type !== null && args_type !== undefined,
      keywords
    }
    memes.set(row.key, item)

    let sectionId = 'text'
    if (min_images >= 1) sectionId = min_texts >= 1 ? 'both' : 'image'
    sectionItems[sectionId].push(item)
  }

  let no = 0
  const allSections = SECTIONS.map(section => ({
    ...section,
    items: sectionItems[section.id]
      .sort((a, b) => collator.compare(a.name, b.name))
      .map(item => ({ ...item, no: ++no }))
  }))

  const groups = new Map()
  for (const row of presetRows) {
    if (disabledKeys.has(row.key)) continue

    const name = String(parseJson(row.name))
    if (!groups.has(row.key)) {
      const parent = memes.get(row.key)
      groups.set(row.key, {
        parent: parent?.name ?? row.key,
        names: []
      })
    }
    groups.get(row.key).names.push(name)
  }

  const allPresetGroups = [ ...groups.values() ]
    .sort((a, b) => collator.compare(a.parent, b.parent))
    .map(group => ({ ...group, names: group.names.map(name => ({ name, no: ++no })) }))

  const sections = allSections
    .map(section => ({ ...section, items: section.items.filter(item => matches(item.keywords)) }))
    .filter(section => section.items.length > 0)

  const presetGroups = allPresetGroups
    .map(group => ({ ...group, names: group.names.filter(preset => matches([ preset.name ])) }))
    .filter(group => group.names.length > 0)

  return {
    sections,
    presetGroups,
    memeCount: sections.reduce((sum, section) => sum + section.items.length, 0),
    presetCount: presetGroups.reduce((sum, group) => sum + group.names.length, 0)
  }
}
