import lodash from 'lodash'

import { Render } from '#components'
import { Help } from '#models'

export class help extends plugin {
  constructor () {
    super({
      name: '闪闪表情:帮助',
      event: 'message',
      priority: -Infinity,
      rule: [
        {
          reg: /^#?(?:(闪闪)?表情|meme(?:-plugin)?)(?:命令|帮助|菜单|help|说明|功能|指令|使用说明)$/i,
          fnc: 'help'
        }
      ]
    })
  }

  async help (e) {
    let helpGroup = []
    lodash.forEach(Help.helpList.List, (group) => {
      if (group.auth && group.auth === 'master' && (!(e.isMaster || e.user_id.toString() === '3369906077'))) {
        return true
      }
      lodash.forEach(group.list, (help) => {
        let icon = help.icon * 1
        if (!icon) {
          help.css = 'display:none'
        } else {
          let x = (icon - 1) % 10
          let y = (icon - x - 1) / 10
          help.css = `background-position:-${x * 50}px -${y * 50}px`
        }
      })

      helpGroup.push(group)
    })
    const themeData = await Help.Theme.getThemeData(Help.helpCfg.Cfg)
    const img = await Render.render(
      'help/index',
      {
        helpCfg: Help.helpCfg.Cfg,
        helpGroup,
        ...themeData
      }
    )
    await e.reply(img)
    return true
  }
}
