/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    // map files change only when the atlas is rebuilt; let browsers cache them for a day
    return [{ source: '/data/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] }];
  },
};
export default nextConfig;
