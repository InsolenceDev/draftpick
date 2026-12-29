import { compare } from './core.js'

self.addEventListener('message', ({data}) => {
  try {
    self.postMessage(compare(data.original, data.revised, data.mode))
  } catch (error) {
    self.postMessage({ error: error.message })
  }
})
