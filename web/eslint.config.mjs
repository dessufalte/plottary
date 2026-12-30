import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = defineConfig([
  ...nextVitals,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    rules: {
      // Halaman di sini mengambil data dari API Express di sisi klien, jadi
      // "ambil lalu setState" di dalam useEffect memang polanya. Aturan ini
      // menyarankan store eksternal atau Suspense; itu rombakan arsitektur,
      // bukan perbaikan bug. Tetap tampil sebagai peringatan.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);

export default eslintConfig;
