import { render } from "ink"
import { Server, type PseudoTtyInfo, type WindowChangeInfo } from "ssh2"
import { Robot } from "./app/App"
import { asInkStdout, createInkStdin, defaultPty } from "./utils/inkStd"

if (!await Bun.file('host.key').exists()) {
	console.log('Host key not found. Creating...')

	Bun.spawn(['ssh-keygen', '-t', 'ed25519', '-f', 'host.key', '-N', ''])
}

new Server({
	hostKeys: [await Bun.file('host.key').text()],
}, (client) => {
	client.on('authentication', (ctx) => {
		ctx.accept()
	})
	client.on('ready', () => {
		console.log('Client connected')
	})

	client.on('session', (accept) => {
		const session = accept();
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
			const stream = accept();
			const stdin = createInkStdin(stream)
			const stdout = asInkStdout(stream.stdout, pty)
			const stderr = asInkStdout(stream.stderr, pty)

			const app = render(<Robot />, {
				stdin,
				stdout,
				stderr,
				exitOnCtrlC: true,
			})
			app.waitUntilExit().finally(() => {
				stream.end()
				client.end()
			})
		})
	})
}).listen(2222)
