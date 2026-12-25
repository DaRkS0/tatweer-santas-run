import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => ({
	// Offline kiosk: the admin password ships in the bundle (accepted for kiosks, not for public web).
	define: { __ADMIN_PASSWORD__: JSON.stringify(loadEnv(mode, '.', '').ADMIN_PASSWORD || '2013') },
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: { runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true) },
			adapter: adapter(), serviceWorker: { register: false }
		})
	]
}));
