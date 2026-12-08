/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false, // hides the Next.js dev badge
  // Lets a second server (e.g. for screenshots) run without clobbering the main .next folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};
export default nextConfig;
