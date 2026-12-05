import Renderer from '../../../lib/renderer/loader.js'
import { Config } from './Config.js'
import { Version } from './Version.js'

function scale (pct = 1) {
  const renderScale = Config.other.renderScale || 100
  const scale = Math.min(2, Math.max(0.5, renderScale / 100))
  pct = pct * scale
  return `style=transform:scale(${pct})`
}

export const Render = {
  /**
   *
   * @param {string} path html模板路径
   * @param {*} params 模板参数
   * @param {*} cfg 渲染参数
   * @param {boolean} multiPage 是否分页截图，默认false
   * @returns
   */
  async render (path, params) {
    path = path.replace(/.html$/, '')
    const savePath = `${path.replace('html/', '')}`
    const data = {
      _Plugin_AliasName: `${Version.Plugin_AliasName}`,
      _res_path: `${Version.Plugin_Path}/resources`.replace(/\\/g, '/'),
      _layout_path: `${Version.Plugin_Path}/resources/common/layout/`.replace(/\\/g, '/'),
      defaultLayout: `${Version.Plugin_Path}/resources/common/layout/default.html`.replace(/\\/g, '/'),
      sys: {
        scale: scale(params?.scale || 1)
      },
      copyright: `${Version.Bot_Name}<span class="version"> ${Version.Bot_Version}</span> & ${Version.Plugin_Name}<span class="version"> ${Version.Plugin_Version}`,
      pageGotoParams: {
        waitUntil: 'load',
        timeout: 60000
      },
      tplFile: `${Version.Plugin_Path}/resources/${path}.html`,
      pluResPath: `${Version.Plugin_Path}/resources/`,
      saveId: path.split('/').pop(),
      imgType: 'jpeg',
      multiPageHeight: 12000,
      ...params
    }
    data.multiPage = true
    // 模板都是静态 HTML，固定用 shotium；未加载时 getRenderer 会退回默认渲染器
    const imgs = await Renderer.getRenderer('shotium').render(`${Version.Plugin_Name}/${savePath}`, data) || []
    const ret = imgs.filter(Boolean).map(img => segment.image(img))
    return ret.length > 0 ? ret : false
  }
}
