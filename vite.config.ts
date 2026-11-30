import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// The dev server honours HOST and PORT. The API address is taken from the first
// of VITE_API_BASE_URL, REACT_APP_API_BASE_URL or API_BASE_URL that is set
// (shell environment or a .env file) and compiled into the app as __API_BASE_URL__.
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const apiBaseUrl =
    env.VITE_API_BASE_URL || env.REACT_APP_API_BASE_URL || env.API_BASE_URL || 'http://127.0.0.1:8000'
  const server = {
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT) || 5173,
    strictPort: true, // fail loudly instead of silently moving to another port
  }

  return {
    plugins: [react()],
    define: { __API_BASE_URL__: JSON.stringify(apiBaseUrl.replace(/\/+$/, '')) },
    server,
    preview: server,
  }
})
