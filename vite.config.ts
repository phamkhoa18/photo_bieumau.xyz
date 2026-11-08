import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleApiRequest } from './server/apiHandler.mjs';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [
        react(),
        {
          name: 'local-api-backend',
          configureServer(server) {
            server.middlewares.use((req, res, next) => {
              if (req.url && req.url.startsWith('/api/')) {
                handleApiRequest(req, res);
                return;
              }
              next();
            });
          },
        },
      ],
      define: {
        // Chỉ truyền tên model hiển thị xuống client, TUYỆT ĐỐI KHÔNG truyền OPENAI_API_KEY xuống trình duyệt
        'process.env.OPENAI_MODEL_FAST': JSON.stringify(env.OPENAI_MODEL_FAST || 'gpt-image-2.6-flare'),
        'process.env.OPENAI_MODEL_PRO': JSON.stringify(env.OPENAI_MODEL_PRO || 'gpt-image-2.6-sunburst')
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
