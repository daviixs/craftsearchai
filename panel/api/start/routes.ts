/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| Painel de administração. Não há cadastro público: o administrador é
| criado pelo seeder (ver database/seeders/admin_seeder.ts).
|
*/

import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import AccessTokensController from '#controllers/access_tokens_controller'
import ProfileController from '#controllers/profile_controller'
import SettingsController from '#controllers/settings_controller'
import ResponsesController from '#controllers/responses_controller'
import StatusController from '#controllers/status_controller'
import KnowledgeController from '#controllers/knowledge_controller'
import ModelsController from '#controllers/models_controller'
import CacheController from '#controllers/cache_controller'

router.get('/', () => {
  return { name: 'claude-chat-bridge api' }
})

router
  .group(() => {
    router.post('auth/login', [AccessTokensController, 'store'])

    router
      .group(() => {
        router.post('auth/logout', [AccessTokensController, 'destroy'])
        router.get('account/profile', [ProfileController, 'show'])

        router.get('status', [StatusController, 'show'])
        router.get('settings', [SettingsController, 'show'])
        router.put('settings', [SettingsController, 'update'])
        router.post('settings/test', [SettingsController, 'test'])
        router.get('responses', [ResponsesController, 'index'])
        router.post('sandbox', [ResponsesController, 'sandbox'])

        router.get('models', [ModelsController, 'index'])

        router.post('cache/clear', [CacheController, 'clear'])

        router.get('knowledge', [KnowledgeController, 'index'])
        router.post('knowledge/reload', [KnowledgeController, 'reload'])
      })
      .use(middleware.auth())
  })
  .prefix('/api/v1')
