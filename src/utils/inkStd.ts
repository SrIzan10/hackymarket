// WARNING: all code in this file is ai generated.
// it is probably the only code that is ai generated in this project

import type { ServerChannel, PseudoTtyInfo, WindowChangeInfo } from "ssh2"
import { Readable } from 'node:stream'

export const defaultPty = {
	cols: 80,
	rows: 24,
	width: 0,
	height: 0,
}

export class MockTtyReadStream extends Readable {
	isTTY = true
	isRaw = false

	constructor() {
		super()
	}

	override _read(): void {}

	setRawMode(mode: boolean): this {
		this.isRaw = mode
		return this
	}

	ref(): this {
		return this
	}

	unref(): this {
		return this
	}
}

export const createInkStdin = (channel: ServerChannel): NodeJS.ReadStream => {
	const stdin = new MockTtyReadStream() as unknown as NodeJS.ReadStream
	channel.on("data", (chunk: Buffer | string) => {
		stdin.push(chunk)
	})
	channel.on("end", () => stdin.push(null))
	channel.on("close", () => stdin.push(null))
	return stdin
}

export const asInkStdout = (stream: NodeJS.WritableStream, pty: PseudoTtyInfo | WindowChangeInfo = defaultPty) => {
	const output = stream as NodeJS.WriteStream
	output.isTTY = true
	output.columns = pty.cols
	output.rows = pty.rows
	;(output as any).clearLine ??= (_: number, callback?: () => void) => {
		callback?.()
		return true
	}
	;(output as any).clearScreenDown ??= (callback?: () => void) => {
		callback?.()
		return true
	}
	;(output as any).cursorTo ??= (_: number, yOrCallback?: number | (() => void), callback?: () => void) => {
		if (typeof yOrCallback === 'function') {
			yOrCallback()
		} else {
			callback?.()
		}
		return true
	}
	;(output as any).moveCursor ??= (_: number, __: number, callback?: () => void) => {
		callback?.()
		return true
	}
	;(output as any).getColorDepth ??= () => 1
	;(output as any).hasColors ??= () => false
	return output
}