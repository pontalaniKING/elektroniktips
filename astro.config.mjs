
// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import { imageGuard } from './src/lib/data/dist-images.ts';

// https://astro.build/config
export default defineConfig({
	site: 'https://elektroniktips.com',
	// Svenska utan prefix. Engelska förbereds under /en/ men inga sidor publiceras ännu.
	i18n: {
		defaultLocale: 'sv',
		locales: ['sv', 'en'],
		routing: { prefixDefaultLocale: false },
	},
	// Bildskyddet ska vara sist, så att det ser allt som hamnat i dist/.
	integrations: [mdx(), sitemap(), imageGuard()],
	fonts: [
		{
			provider: fontProviders.local(),
			name: 'Atkinson',
			cssVariable: '--font-atkinson',
			fallbacks: ['sans-serif'],
			options: {
				variants: [
					{
						src: ['./src/assets/fonts/atkinson-regular.woff'],
						weight: 400,
						style: 'normal',
						display: 'swap',
					},
					{
						src: ['./src/assets/fonts/atkinson-bold.woff'],
						weight: 700,
						style: 'normal',
						display: 'swap',
					},
				],
			},
		},
	],
});
