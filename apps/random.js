import { Config, Version } from '#components'
import { Meme, Utils } from '#models'

/** 生成失败时最多再换几个表情 */
const MAX_ATTEMPTS = 3

/**
 * 不带任何输入也能生成：图片只靠发送者头像补 1 张，文字靠默认文字（或开启 userName 时的昵称）补齐
 * @param {object} params - 表情参数
 * @returns {boolean}
 */
function canMakeWithoutInput ({ min_images = 0, min_texts = 0, default_texts: defaultTexts }) {
  if (min_images > 1) return false
  if (min_texts === 0) return true
  if (Array.isArray(defaultTexts) && defaultTexts.length > 0) return true
  return Boolean(Config.meme.userName) && min_texts === 1
}

export class random extends plugin {
  constructor () {
    super({
      name: '闪闪表情:随机表情包',
      event: 'message',
      priority: -Infinity,
      rule: [
        {
          reg: /^#?(?:(闪闪)?表情|meme(?:-plugin)?)?随机(?:表情|meme)(包)?$/i,
          fnc: 'random'
        }
      ]
    })
  }

  async random (e) {
    if (!Config.meme.enable) return false
    try {
      // 复用列表数据：已排除全局禁用的表情，序号与 #表情列表 一致
      const { sections } = await Meme.buildMemeList()
      const candidates = sections
        .flatMap(section => section.items)
        .filter(item => canMakeWithoutInput(item.params))

      if (candidates.length === 0) {
        throw new Error('未找到可用的表情包')
      }

      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[ candidates[i], candidates[j] ] = [ candidates[j], candidates[i] ]
      }

      let attempts = 0
      let lastError
      for (const item of candidates) {
        const access = await Utils.Tools.checkMemeAccess(e.user_id, item.key)
        if (!access.pass) continue

        attempts++
        try {
          const { min_texts, max_texts, min_images, max_images, default_texts, args_type } = item.params
          const result = await Meme.make(
            e,
            item.key,
            min_texts,
            max_texts,
            min_images,
            max_images,
            default_texts,
            args_type ?? null,
            ''
          )

          const title = item.aliasText ? `${item.no}. ${item.name}（${item.aliasText}）` : `${item.no}. ${item.name}`
          await e.reply([ `本次随机表情：${title}\n`, segment.image(result) ])
          return true
        } catch (error) {
          lastError = error
          logger.warn(`[${Version.Plugin_AliasName}] 随机表情 ${item.key} 生成失败，换下一个: ${error.message}`)
          if (attempts >= MAX_ATTEMPTS) break
        }
      }

      throw lastError ?? new Error('未找到可用的表情包')
    } catch (error) {
      logger.error(error.message)
      if (Config.meme.errorReply) {
        await e.reply(`[${Version.Plugin_AliasName}] 生成随机表情失败, 错误信息: ${error.message}`)
      }
      return true
    }
  }
}
