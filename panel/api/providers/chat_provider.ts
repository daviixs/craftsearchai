import type { ApplicationService } from '@adonisjs/core/types'

/** Sobe o serviço de chat só no servidor web (não em `ace` nem em testes). */
export default class ChatProvider {
  constructor(protected app: ApplicationService) {}

  async ready() {
    if (this.app.getEnvironment() !== 'web') return
    const { chatService } = await import('#services/chat/service')
    chatService.start()
  }

  async shutdown() {
    const { chatService } = await import('#services/chat/service')
    chatService.stop()
  }
}
