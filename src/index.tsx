import { randomBytes } from "crypto"
import { render } from "ink"
import { Server, type PseudoTtyInfo, type ServerChannel, type WindowChangeInfo } from "ssh2"
import { Robot } from "./app/App"
import { startHttpServer } from "./http"
import { prisma } from "./utils/prisma"
import { asInkStdout, createInkStdin, defaultPty } from "./utils/inkStd"

if (!await Bun.file('host.key').exists()) {
	console.log('Host key not found. Creating...')
	Bun.spawn(['ssh-keygen', '-t', 'ed25519', '-f', 'host.key', '-N', ''])
}

startHttpServer()

new Server({
	hostKeys: [await Bun.file('host.key').text()],
}, (client) => {
	let authLink: string | null = null

	client.on('authentication', async (ctx) => {
		if (ctx.method !== 'publickey') return ctx.reject()

		const key = `${ctx.key.algo} ${ctx.key.data.toString("base64")}`
		const user = await prisma.user.findUnique({ where: { publicKey: key } })

		if (!user) {
			const code = randomBytes(24).toString("base64url")
			await prisma.createAccount.upsert({
				where: { publicKey: key },
				create: { code, publicKey: key },
				update: { code },
			})
			authLink = `http://localhost:3001/auth/ssh?code=${code}`
			return ctx.accept()
		}

		authLink = null
		ctx.accept()
	})

	client.on('ready', () => {})

	client.on('session', (accept) => {
		const session = accept()

		if (authLink) {
			session.on('pty', (accept) => accept())
			session.on('shell', (accept) => {
				const stream = accept()
				const msg = `\r\nNo account linked. Authenticate here: ${authLink}\r\n`
				stream.stderr?.write?.(msg) || stream.write(msg)
				stream.exit(1)
				stream.end()
				client.end()
			})
			session.on('exec', (accept) => {
				const stream = accept()
				stream.stderr?.write?.(authLink!) || stream.write(authLink!)
				stream.exit(1)
				stream.end()
				client.end()
			})
			return
		}

		let pty: PseudoTtyInfo | WindowChangeInfo = defaultPty

		session.on('pty', (accept, _reject, info) => {
			pty = info
			accept()
		})
		session.on('window-change', (accept, _reject, info) => {
			pty = info
			accept()
		})
		session.on('shell', (accept) => {
			const stream = accept()
			const stdin = createInkStdin(stream)
			const stdout = asInkStdout(stream.stdout, pty)
			const stderr = asInkStdout(stream.stderr, pty)

			const app = render(<Robot />, { stdin, stdout, stderr, exitOnCtrlC: true })
			app.waitUntilExit().finally(() => {
				stream.end()
				client.end()
			})
		})
	})
}).listen(2222)
