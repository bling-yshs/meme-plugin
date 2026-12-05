import { Config, Render, Version } from '#components'
import { Meme } from '#models'

export class list extends plugin {
  constructor () {
    super({
      name: '清语表情:列表',
      event: 'message',
      priority: -Infinity,
      rule: [
        {
          reg: /^#?(?:(清语)?表情|meme(?:-plugin)?)列表$/i,
          fnc: 'list'
        }
      ]
    })
  }

  async list (e) {
    if (!Config.meme.enable) return false
    try {
      const data = await Meme.buildMemeList()

      if (data.memeCount === 0) {
        await e.reply(`[${Version.Plugin_AliasName}]没有找到表情列表, 请使用[#清语表情更新资源], 稍后再试`, true)
        return true
      }

      const img = await Render.render('list/index', {
        viewport: Meme.listViewport,
        title: '清语表情列表',
        summary: `共 ${data.memeCount} 个表情 · ${data.presetCount} 个预设`,
        ...data
      })
      await e.reply(img)
      return true
    } catch (error) {
      logger.error('加载表情列表失败:', error)
      await e.reply('加载表情列表失败，请稍后重试', true)
      return true
    }
  }
}
