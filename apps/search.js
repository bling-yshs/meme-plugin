import { Config, Render, Version } from '#components'
import { Meme } from '#models'

export class search extends plugin {
  constructor () {
    super({
      name: '清语表情:搜索',
      event: 'message',
      priority: -Infinity,
      rule: [ {
        reg: /^#?(?:(清语)?表情|meme(?:-plugin)?)搜索\s*(.+)\s*$/i,
        fnc: 'search'
      } ]
    })
  }

  async search (e) {
    if (!Config.meme.enable) return false
    try {
      const match = e.msg.match(this.rule[0].reg)
      const keyword = match[2].trim()

      if (!keyword) {
        await e.reply('请提供搜索的表情关键字', true)
        return true
      }

      const data = await Meme.buildMemeList(keyword)
      const total = data.memeCount + data.presetCount

      if (total === 0) {
        await e.reply(`未找到与 "${keyword}" 相关的表情`, true)
        return true
      }

      const img = await Render.render('list/index', {
        viewport: Meme.listViewport,
        title: `搜索：${keyword}（${total} 个）`,
        ...data
      })
      await e.reply(img, true)
      return true

    } catch (error) {
      logger.error(`[${Version.Plugin_AliasName}] 搜索表情失败: ${error}`)
      await e.reply(`[${Version.Plugin_AliasName}] 搜索表情失败，请稍后重试`, true)
      return true
    }
  }
}
