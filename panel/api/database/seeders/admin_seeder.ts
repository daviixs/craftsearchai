import User from '#models/user'
import { BaseSeeder } from '@adonisjs/lucid/seeders'

/**
 * Cria o administrador do painel a partir das variáveis:
 *   ADMIN_EMAIL, ADMIN_PASSWORD (mínimo 8 caracteres)
 * Rodar com: node ace db:seed --files database/seeders/admin_seeder.ts
 */
export default class extends BaseSeeder {
  async run() {
    const email = process.env.ADMIN_EMAIL
    const password = process.env.ADMIN_PASSWORD

    if (!email || !password || password.length < 8) {
      throw new Error('Defina ADMIN_EMAIL e ADMIN_PASSWORD (senha com 8+ caracteres).')
    }

    const existing = await User.findBy('email', email)
    if (existing) {
      console.log(`Administrador ${email} já existe; nada a fazer.`)
      return
    }

    await User.create({ fullName: 'Administrador', email, password })
    console.log(`Administrador ${email} criado.`)
  }
}
