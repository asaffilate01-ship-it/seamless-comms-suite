import { defineConfig } from "vite";

// The QR reader remains a static dependency. An initial load primes it even
// when the first ever scan on this device takes place without a connection.
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: "qr-reader", test: /node_modules[\\/]jsqr[\\/]/ }] },
      },
    },
  },
});
