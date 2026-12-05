import { Config, Version } from '#components'

class Request {
  /**
   * 发送请求
   * @param {object} options
   * @param {string} options.url - 请求地址
   * @param {string} options.method - 请求方法
   * @param {object} [options.params] - 查询参数
   * @param {object} [options.headers] - 请求头
   * @param {*} [options.body] - 请求体
   * @param {'json' | 'text' | 'arraybuffer'} [options.responseType] - 响应类型
   * @returns {Promise<{success: boolean, statcode: number|string, data: *, message?: string}>}
   *   HEAD 请求的 data 为响应头对象，arraybuffer 的 data 为 Buffer
   */
  async request ({ url, method, params = {}, headers = {}, body, responseType = 'json' }) {
    const target = new URL(url)
    for (const [ key, value ] of Object.entries(params)) {
      target.searchParams.append(key, value)
    }

    let response
    try {
      response = await fetch(target, {
        method,
        headers: {
          'User-Agent': `${Version.Plugin_Name}/v${Version.Plugin_Version}`,
          ...headers
        },
        body,
        signal: AbortSignal.timeout(Config.server.timeout * 1000)
      })
    } catch (error) {
      return {
        success: false,
        statcode: error.name,
        data: {},
        message: '网络错误'
      }
    }

    if (!response.ok) {
      return {
        success: false,
        statcode: response.status,
        data: {},
        message: response.status === 502 ? '网络错误' : (await response.text().catch(() => '') || '未知错误')
      }
    }

    try {
      let data
      if (method === 'HEAD') {
        data = Object.fromEntries(response.headers)
      } else if (responseType === 'arraybuffer') {
        data = Buffer.from(await response.arrayBuffer())
      } else if (responseType === 'text') {
        data = await response.text()
      } else {
        data = await response.json()
      }
      return { success: true, statcode: response.status, data }
    } catch (error) {
      return {
        success: false,
        statcode: response.status,
        data: {},
        message: error.name === 'TimeoutError' ? '网络错误' : error.message
      }
    }
  }

  /**
   * GET 请求
   */
  async get (url, params = {}, headers = {}, responseType = 'json') {
    return this.request({ url, method: 'GET', params, headers, responseType })
  }

  /**
   * HEAD 请求
   */
  async head (url, params = {}, headers = {}) {
    return this.request({ url, method: 'HEAD', params, headers })
  }

  /**
   * POST 请求
   */
  async post (url, data = {}, headers = {}, responseType = 'json') {
    const isFormData = data instanceof FormData
    return this.request({
      url,
      method: 'POST',
      headers: isFormData ? headers : { 'Content-Type': 'application/json', ...headers },
      body: isFormData ? data : JSON.stringify(data),
      responseType
    })
  }
}

export default new Request()
