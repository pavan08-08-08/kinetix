import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// HTTPS is needed so a phone on the same Wi-Fi can use the camera during development.
export default defineConfig({ plugins: [react(), tailwindcss(), basicSsl()] });
