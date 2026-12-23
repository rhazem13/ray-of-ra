// cssMinify off: Vite's CSS minifier drops `translate` when a rule also has `transform`, which moved the hint off screen.
export default { base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1200, cssMinify: false } };
