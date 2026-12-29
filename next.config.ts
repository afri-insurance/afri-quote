import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Read by the server, never public: they must be sent with the server code.
  outputFileTracingIncludes: { "/**": ["./documents/general-terms/*.pdf"] },
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/,
      use: ["@svgr/webpack"],
    });
    return config;
  },
    
    turbopack: {
      rules: {
        '*.svg': {
          loaders: ['@svgr/webpack'],
          as: '*.js',
        },
      },
    },
  
};

export default nextConfig;
