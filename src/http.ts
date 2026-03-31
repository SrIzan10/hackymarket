import { prisma } from "./utils/prisma"

const issuer = "https://auth.hackclub.com"
const redirectUri = "http://localhost:3001/auth/callback"
const clientId = process.env.HACKCLUB_CLIENT_ID
const clientSecret = process.env.HACKCLUB_CLIENT_SECRET

const pendingLogins = new Map<string, { code: string, username: string }>()

function renderUsernamePage(code: string) {
	return new Response(`<!doctype html>
<html lang="en">
<body>
	<h1>very professional username select</h1>
	<form method="post" action="/auth/ssh">
		<label>
			Username
			<input name="username" autocomplete="username" required />
		</label>
		<input type="hidden" name="code" value="${code}" />
		<button type="submit">Continue</button>
	</form>
</body>
</html>`, {
		headers: { "content-type": "text/html; charset=utf-8" },
	})
}

export function startHttpServer() {
	Bun.serve({
		port: 3001,
		async fetch(request) {
			const url = new URL(request.url)

			if (url.pathname === "/auth/ssh" && request.method === "GET") {
				const code = url.searchParams.get("code")
				if (!code) return new Response("missing code", { status: 400 })

				const pending = await prisma.createAccount.findUnique({ where: { code } })
				if (!pending) return new Response("invalid link", { status: 404 })

				return renderUsernamePage(code)
			}

			if (url.pathname === "/auth/ssh" && request.method === "POST") {
				const form = await request.formData()
				const code = form.get("code")?.toString().trim()
				const username = form.get("username")?.toString().trim()
				if (!code || !username) return new Response("missing form fields", { status: 400 })

				const pending = await prisma.createAccount.findUnique({ where: { code } })
				if (!pending) return new Response("invalid link", { status: 404 })

				const state = crypto.randomUUID()
				pendingLogins.set(state, { code, username })

				const authUrl = new URL("/oauth/authorize", issuer)
				authUrl.searchParams.set("client_id", clientId!)
				authUrl.searchParams.set("redirect_uri", redirectUri)
				authUrl.searchParams.set("response_type", "code")
				authUrl.searchParams.set("scope", "openid email slack_id verification_status")
				authUrl.searchParams.set("state", state)

				return Response.redirect(authUrl.toString())
			}

			if (url.pathname === "/auth/callback") {
				const state = url.searchParams.get("state")
				const code = url.searchParams.get("code")
				if (!state || !code) return new Response("missing params", { status: 400 })

				const login = pendingLogins.get(state)
				if (!login) return new Response("expired", { status: 400 })
				pendingLogins.delete(state)

				const tokenRes = await fetch(`${issuer}/oauth/token`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						client_id: clientId,
						client_secret: clientSecret,
						redirect_uri: redirectUri,
						code,
						grant_type: "authorization_code",
					}),
				})

				const tokens = await tokenRes.json() as any
				if (!tokens.access_token) return new Response("token failed", { status: 400 })

				const meRes = await fetch(`${issuer}/api/v1/me`, {
					headers: { authorization: `Bearer ${tokens.access_token}` },
				})

				const me = await meRes.json() as any
				const id = me.identity?.id
				const email = me.identity?.primary_email
				const slackId = me.identity?.slack_id
				if (!id || !email || !slackId) return new Response("missing profile", { status: 400 })

				const pending = await prisma.createAccount.findUnique({ where: { code: login.code } })
				if (!pending) return new Response("link used", { status: 404 })

				const existingUsername = await prisma.user.findUnique({ where: { username: login.username } })
				if (existingUsername && existingUsername.hcaId !== id) {
					return new Response("username already taken, to thru the link again and select another one", { status: 409 })
				}

				const user = await prisma.$transaction(async (tx) => {
					const u = await tx.user.upsert({
						where: { hcaId: id },
						create: {
							hcaId: id,
							publicKey: pending.publicKey,
							slackId,
							username: login.username,
							email,
						},
						update: {
							publicKey: pending.publicKey,
							slackId,
							username: login.username,
							email,
						},
					})
					await tx.createAccount.delete({ where: { id: pending.id } })
					return u
				})

				return new Response(`linked ${user.username}. reconnect now.`)
			}

			return new Response("not found", { status: 404 })
		},
	})
}
