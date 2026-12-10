import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import svgr from 'vite-plugin-svgr'
import react from '@vitejs/plugin-react'

const newsDocument = (): Plugin => {
	const rewrite = (request: import('node:http').IncomingMessage, _response: import('node:http').ServerResponse, next: () => void) => {
		if (/^\/noticias(?:\/(?:entrar)?)?(?:\?|$)/.test(request.url ?? '')) request.url = '/noticias.html'
		next()
	}
	return {
		name: 'household-news-document',
		configureServer(server) { server.middlewares.use(rewrite) },
		configurePreviewServer(server) { server.middlewares.use(rewrite) },
	}
}

export default defineConfig({
	plugins: [
		newsDocument(),
		react(),
		svgr({
			svgrOptions: {
				exportType: 'default',
			},
			include: '**/*.svg?react',
		}),
	],
	base: '/',
	resolve: {
		alias: {
			'@': '/src',
			'@/assets': '/src/assets',
			'@/components': '/src/components',
			'@/hooks': '/src/hooks',
			'@/services': '/src/services',
			'@/utils': '/src/utils',
			'@/models': '/src/models',
			'@/store': '/src/store',
			'@/environments': '/src/environments',
			'@/layouts': '/src/layouts',
			'@/navigation': '/src/navigation',
		},
	},
	build: {
		outDir: 'dist',
		assetsDir: 'assets',
		sourcemap: false,
		rollupOptions: {
			input: {
				household: fileURLToPath(new URL('./index.html', import.meta.url)),
				news: fileURLToPath(new URL('./noticias.html', import.meta.url)),
			},
			output: {
				manualChunks: undefined,
			},
		},
	},
	server: {
		port: 5173,
		host: true,
	},
	test: {
		include: ['src/**/*.{test,spec}.{ts,tsx}'],
		environment: 'jsdom',
		setupFiles: './src/test/setup.ts',
		css: true,
		clearMocks: true,
	},
})
